import type { WeatherErrorCode, WeatherPayload } from "./api";
import { buildRecommendations, type Recommendation } from "./recommendations";
import { computeSkyCred, type ScoreResult } from "./scoring";
import {
  normalizeOpenMeteo,
  normalizeWeatherApi,
  type NormalizedWeather,
  type OpenMeteoPlace,
} from "./weather";

export type { WeatherErrorCode, WeatherPayload };

export const WEATHER_MESSAGES = {
  EMPTY_QUERY: "Please enter a city name to check its sky.",
  INVALID_QUERY:
    "That doesn't look like a city name. Try something like “London” or “New Delhi”.",
  RATE_LIMITED: "The weather service is busy right now. Please try again in a moment.",
  UPSTREAM_TIMEOUT: "The weather service took too long to respond. Please try again.",
  UPSTREAM_UNAVAILABLE: "Weather data is temporarily unavailable. Please try again shortly.",
  INVALID_RESPONSE:
    "We received an unexpected response from the weather service. Please try again.",
} as const;

export function cityNotFoundMessage(query: string): string {
  return `We couldn't find “${query}”. Check the spelling or try a nearby major city.`;
}

export class WeatherServiceError extends Error {
  readonly code: WeatherErrorCode;
  readonly status: number;
  readonly retryable: boolean;

  constructor(code: WeatherErrorCode, message: string, status: number, retryable: boolean) {
    super(message);
    this.name = "WeatherServiceError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

const UPSTREAM_TIMEOUT_MS = 6000;
const MAX_QUERY_LENGTH = 80;

/**
 * Validates and normalizes user input before it reaches any upstream service.
 * Accepts letters (any language), numbers, spaces and common place punctuation.
 */
export function sanitizeQuery(raw: string): string {
  if (typeof raw !== "string" || raw.length > 160) {
    throw new WeatherServiceError("INVALID_QUERY", WEATHER_MESSAGES.INVALID_QUERY, 400, false);
  }
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();

  if (!cleaned) {
    throw new WeatherServiceError("EMPTY_QUERY", WEATHER_MESSAGES.EMPTY_QUERY, 400, false);
  }
  if (
    !/\p{L}/u.test(cleaned) ||
    !/^[\p{L}\p{M}\p{N}\s,.'’()\-/]+$/u.test(cleaned)
  ) {
    throw new WeatherServiceError("INVALID_QUERY", WEATHER_MESSAGES.INVALID_QUERY, 400, false);
  }
  return cleaned;
}

interface UpstreamResponse {
  status: number;
  ok: boolean;
  text: string;
}

async function fetchUpstream(url: string): Promise<UpstreamResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const text = await res.text();
    return { status: res.status, ok: res.ok, text };
  } catch (err) {
    if ((err as { name?: string } | null)?.name === "AbortError") {
      throw new WeatherServiceError(
        "UPSTREAM_TIMEOUT",
        WEATHER_MESSAGES.UPSTREAM_TIMEOUT,
        504,
        true,
      );
    }
    throw new WeatherServiceError(
      "UPSTREAM_UNAVAILABLE",
      WEATHER_MESSAGES.UPSTREAM_UNAVAILABLE,
      502,
      true,
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new WeatherServiceError(
      "INVALID_RESPONSE",
      WEATHER_MESSAGES.INVALID_RESPONSE,
      502,
      true,
    );
  }
}

interface RawProviderResult {
  weather: NormalizedWeather;
  raw: string;
}

/** Primary provider: WeatherAPI.com (server-side key only). */
async function fromWeatherApi(query: string, key: string): Promise<RawProviderResult> {
  const url =
    `https://api.weatherapi.com/v1/current.json?key=${encodeURIComponent(key)}` +
    `&q=${encodeURIComponent(query)}&aqi=no&lang=en`;
  const res = await fetchUpstream(url);

  if (res.status === 429) {
    throw new WeatherServiceError("RATE_LIMITED", WEATHER_MESSAGES.RATE_LIMITED, 503, true);
  }

  const parsed = res.text ? (parseJson(res.text) as Record<string, unknown> | null) : null;
  const upstreamError = parsed?.error as { code?: number; message?: string } | undefined;

  if (upstreamError || !res.ok) {
    const apiCode = Number(upstreamError?.code);
    if (apiCode === 1006 || apiCode === 1005) {
      throw new WeatherServiceError("CITY_NOT_FOUND", cityNotFoundMessage(query), 404, false);
    }
    if (apiCode === 2007 || apiCode === 2008) {
      throw new WeatherServiceError("RATE_LIMITED", WEATHER_MESSAGES.RATE_LIMITED, 503, true);
    }
    throw new WeatherServiceError(
      "UPSTREAM_UNAVAILABLE",
      WEATHER_MESSAGES.UPSTREAM_UNAVAILABLE,
      502,
      true,
    );
  }

  if (!parsed || typeof parsed !== "object") {
    throw new WeatherServiceError(
      "INVALID_RESPONSE",
      WEATHER_MESSAGES.INVALID_RESPONSE,
      502,
      true,
    );
  }

  try {
    return { weather: normalizeWeatherApi(parsed, query), raw: res.text };
  } catch {
    throw new WeatherServiceError(
      "INVALID_RESPONSE",
      WEATHER_MESSAGES.INVALID_RESPONSE,
      502,
      true,
    );
  }
}

function pickOpenMeteoPlace(results: OpenMeteoPlace[], hint: string): OpenMeteoPlace {
  if (!hint) return results[0];
  const codeHint = hint.toLowerCase();
  const match = results.find((place) => {
    const geo = place as OpenMeteoPlace & { admin2?: string; country_code?: string };
    const fields = [geo.country, geo.admin1, geo.admin2].filter(
      (v): v is string => typeof v === "string" && v.length > 0,
    );
    if (fields.some((v) => v.toLowerCase().includes(codeHint))) return true;
    if (geo.country_code && geo.country_code.toLowerCase() === codeHint) return true;
    return false;
  });
  return match ?? results[0];
}

/** Fallback provider: Open-Meteo (keyless, used if WeatherAPI is not configured or fails). */
async function fromOpenMeteo(query: string): Promise<RawProviderResult> {
  const parts = query
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const name = parts[0] ?? query;
  const hint = parts.slice(1).join(" ").toLowerCase();

  const geoUrl =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}` +
    `&count=8&language=en&format=json`;
  const geoRes = await fetchUpstream(geoUrl);
  if (geoRes.status === 429) {
    throw new WeatherServiceError("RATE_LIMITED", WEATHER_MESSAGES.RATE_LIMITED, 503, true);
  }
  if (!geoRes.ok) {
    throw new WeatherServiceError(
      "UPSTREAM_UNAVAILABLE",
      WEATHER_MESSAGES.UPSTREAM_UNAVAILABLE,
      502,
      true,
    );
  }
  const geoParsed = parseJson(geoRes.text) as { results?: OpenMeteoPlace[] } | null;
  const results = Array.isArray(geoParsed?.results) ? geoParsed.results : [];
  if (results.length === 0) {
    throw new WeatherServiceError("CITY_NOT_FOUND", cityNotFoundMessage(query), 404, false);
  }
  const place = pickOpenMeteoPlace(results, hint);

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(place.latitude))}` +
    `&longitude=${encodeURIComponent(String(place.longitude))}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,` +
    `weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index` +
    `&timezone=auto`;
  const forecastRes = await fetchUpstream(forecastUrl);
  if (forecastRes.status === 429) {
    throw new WeatherServiceError("RATE_LIMITED", WEATHER_MESSAGES.RATE_LIMITED, 503, true);
  }
  if (!forecastRes.ok) {
    throw new WeatherServiceError(
      "UPSTREAM_UNAVAILABLE",
      WEATHER_MESSAGES.UPSTREAM_UNAVAILABLE,
      502,
      true,
    );
  }
  const forecastParsed = parseJson(forecastRes.text);

  try {
    return { weather: normalizeOpenMeteo(place, forecastParsed, query), raw: forecastRes.text };
  } catch {
    throw new WeatherServiceError(
      "INVALID_RESPONSE",
      WEATHER_MESSAGES.INVALID_RESPONSE,
      502,
      true,
    );
  }
}

function buildPayload(query: string, result: RawProviderResult): WeatherPayload {
  const score = computeSkyCred(result.weather);
  const recommendations = buildRecommendations(result.weather, score);
  return {
    ok: true,
    query,
    weather: result.weather,
    score,
    recommendations,
    raw: result.raw,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Resolves weather for a validated query. WeatherAPI.com is the primary
 * provider when WEATHERAPI_KEY is configured; Open-Meteo keeps the app
 * available if WeatherAPI is unreachable, rate-limited or unconfigured.
 */
export async function resolveWeather(query: string): Promise<WeatherPayload> {
  const key = process.env.WEATHERAPI_KEY?.trim();
  let primaryError: unknown = null;

  if (key) {
    try {
      return buildPayload(query, await fromWeatherApi(query, key));
    } catch (err) {
      if (
        err instanceof WeatherServiceError &&
        (err.code === "CITY_NOT_FOUND" ||
          err.code === "INVALID_QUERY" ||
          err.code === "EMPTY_QUERY")
      ) {
        throw err;
      }
      primaryError = err;
      console.warn(
        `[sky-cred] WeatherAPI failed for "${query}" (${(err as Error)?.message ?? "unknown error"}); trying Open-Meteo fallback.`,
      );
    }
  }

  try {
    return buildPayload(query, await fromOpenMeteo(query));
  } catch (err) {
    if (err instanceof WeatherServiceError && err.code === "CITY_NOT_FOUND") throw err;
    if (primaryError instanceof WeatherServiceError && primaryError.code === "RATE_LIMITED") {
      throw primaryError;
    }
    if (err instanceof WeatherServiceError) throw err;
    throw new WeatherServiceError(
      "UPSTREAM_UNAVAILABLE",
      WEATHER_MESSAGES.UPSTREAM_UNAVAILABLE,
      502,
      true,
    );
  }
}
