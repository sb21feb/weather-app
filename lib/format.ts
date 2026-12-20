import type { Provider } from "./weather";

/** Rounds for display; returns an em dash for missing or non-finite values. */
export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const factor = 10 ** digits;
  return String(Math.round(value * factor) / factor);
}

export function formatTemp(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return String(Math.round(value));
}

export function formatCoordinate(value: number | null | undefined): string {
  return formatNumber(value, 2);
}

export function humidityHint(humidity: number | null | undefined): string {
  if (humidity == null || !Number.isFinite(humidity)) return "Unavailable";
  if (humidity < 30) return "Dry";
  if (humidity <= 60) return "Comfortable";
  if (humidity <= 75) return "A little muggy";
  return "Muggy";
}

export function uvCategory(uv: number | null | undefined): string {
  if (uv == null || !Number.isFinite(uv)) return "Unavailable";
  if (uv <= 2) return "Low";
  if (uv <= 5) return "Moderate";
  if (uv <= 7) return "High";
  if (uv <= 10) return "Very high";
  return "Extreme";
}

export function providerLabel(provider: Provider | null | undefined): string {
  if (provider === "open-meteo") return "Open-Meteo";
  return "WeatherAPI.com";
}

/** Turns "Delhi, India" into "Delhi" for loading / error copy. */
export function cityLabel(query: string): string {
  const first = query.split(",")[0]?.trim();
  return first || query.trim();
}

/**
 * "Region, Country" sub-line with the city name de-duplicated.
 * e.g. { name: "Delhi", region: "Delhi", country: "India" } → "India"
 */
export function locationSubtitle(location: {
  name: string;
  region: string;
  country: string;
}): string {
  const name = location.name.trim().toLowerCase();
  const parts: string[] = [];
  if (location.region && location.region.trim().toLowerCase() !== name) parts.push(location.region.trim());
  if (location.country && location.country.trim().toLowerCase() !== name) parts.push(location.country.trim());
  return parts.join(", ");
}

function parseLocalTime(localTime: string | null | undefined): {
  date: Date;
  hours: string;
  minutes: string;
} | null {
  if (!localTime) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(localTime.trim());
  if (!match) return null;
  const [, y, mo, d, hh, mm] = match;
  const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(hh), Number(mm));
  if (Number.isNaN(date.getTime())) return null;
  return { date, hours: hh, minutes: mm };
}

/** "2026-12-20 15:30" → "Sun, 20 Dec · 15:30" (timezone-agnostic, no Date shifting). */
export function formatLocalDateTime(localTime: string | null | undefined): string {
  const parsed = parseLocalTime(localTime);
  if (!parsed) return localTime?.trim() || "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).formatToParts(parsed.date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("weekday")}, ${part("day")} ${part("month")} · ${parsed.hours}:${parsed.minutes}`;
}

/** "2026-12-20 15:30" → "15:30" */
export function formatClock(localTime: string | null | undefined): string {
  const parsed = parseLocalTime(localTime);
  if (!parsed) return localTime?.trim() || "";
  return `${parsed.hours}:${parsed.minutes}`;
}
