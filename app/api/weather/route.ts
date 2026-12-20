import { NextResponse } from "next/server";
import {
  resolveWeather,
  sanitizeQuery,
  WEATHER_MESSAGES,
  WeatherServiceError,
} from "@/lib/weather-server";
import type { WeatherPayload } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;

interface CacheEntry {
  expiresAt: number;
  payload: WeatherPayload;
}

// Best-effort in-memory cache per warm serverless instance. Reduces repeated
// upstream API calls (and rate-limit pressure) without persisting user data.
const responseCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<WeatherPayload>>();

function errorResponse(err: WeatherServiceError): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: { code: err.code, message: err.message, retryable: err.retryable },
    },
    { status: err.status, headers: { "Cache-Control": "no-store" } },
  );
}

function successResponse(payload: WeatherPayload, cacheState: "HIT" | "MISS", fresh: boolean) {
  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": fresh
        ? "no-store"
        : "public, s-maxage=300, stale-while-revalidate=600",
      "X-SKYCRED-Cache": cacheState,
    },
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const fresh = searchParams.get("fresh") === "1";

  let query: string;
  try {
    query = sanitizeQuery(searchParams.get("q") ?? "");
  } catch (err) {
    if (err instanceof WeatherServiceError) return errorResponse(err);
    return errorResponse(
      new WeatherServiceError("INVALID_QUERY", WEATHER_MESSAGES.INVALID_QUERY, 400, false),
    );
  }

  const key = query.toLowerCase();
  const now = Date.now();

  if (!fresh) {
    const hit = responseCache.get(key);
    if (hit && hit.expiresAt > now) {
      return successResponse(hit.payload, "HIT", false);
    }
    if (hit) responseCache.delete(key);
  }

  try {
    let pending = inflight.get(key);
    if (!pending) {
      pending = resolveWeather(query);
      inflight.set(key, pending);
      void pending.finally(() => inflight.delete(key)).catch(() => undefined);
    }
    const payload = await pending;

    if (responseCache.size >= CACHE_MAX_ENTRIES) {
      const oldest = responseCache.keys().next().value;
      if (oldest !== undefined) responseCache.delete(oldest);
    }
    responseCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });

    return successResponse(payload, "MISS", fresh);
  } catch (err) {
    if (err instanceof WeatherServiceError) return errorResponse(err);
    console.error("[sky-cred] unexpected weather error", err);
    return errorResponse(
      new WeatherServiceError(
        "UPSTREAM_UNAVAILABLE",
        WEATHER_MESSAGES.UPSTREAM_UNAVAILABLE,
        502,
        true,
      ),
    );
  }
}
