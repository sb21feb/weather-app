import type { Recommendation } from "./recommendations";
import type { ScoreResult } from "./scoring";
import type { NormalizedWeather } from "./weather";

export type WeatherErrorCode =
  | "EMPTY_QUERY"
  | "INVALID_QUERY"
  | "CITY_NOT_FOUND"
  | "RATE_LIMITED"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_UNAVAILABLE"
  | "INVALID_RESPONSE"
  | "NETWORK_ERROR";

export interface WeatherPayload {
  ok: true;
  query: string;
  weather: NormalizedWeather;
  score: ScoreResult;
  recommendations: Recommendation[];
  /** Original upstream response body, preserved verbatim for the Raw JSON view. */
  raw: string;
  fetchedAt: string;
}

export interface WeatherErrorBody {
  ok: false;
  error: {
    code: WeatherErrorCode;
    message: string;
    retryable: boolean;
  };
}

export type WeatherApiResponse = WeatherPayload | WeatherErrorBody;

export interface RecentSearch {
  query: string;
  label: string;
  country: string;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
