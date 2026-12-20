import type { NormalizedWeather } from "@/lib/weather";

export function makeWeather(
  overrides: {
    tempC?: number | null;
    feelsLikeC?: number | null;
    humidity?: number | null;
    windKph?: number | null;
    uv?: number | null;
    precipMm?: number | null;
    kind?: NormalizedWeather["current"]["kind"];
    conditionText?: string;
    severeLabel?: string | null;
    visibilityKm?: number | null;
    isDay?: boolean;
    country?: string;
    name?: string;
  } = {},
): NormalizedWeather {
  const tempC = overrides.tempC === undefined ? 22 : overrides.tempC;
  return {
    provider: "weatherapi",
    query: "Test City",
    location: {
      name: overrides.name ?? "Test City",
      region: "Test Region",
      country: overrides.country ?? "Testland",
      lat: 1,
      lon: 2,
      timezone: "UTC",
      localTime: "2026-12-20 12:00",
    },
    current: {
      tempC,
      feelsLikeC: overrides.feelsLikeC === undefined ? tempC : overrides.feelsLikeC,
      conditionText: overrides.conditionText ?? "Sunny",
      conditionCode: 1000,
      kind: overrides.kind ?? "clear",
      isDay: overrides.isDay ?? true,
      humidity: overrides.humidity === undefined ? 45 : overrides.humidity,
      windKph: overrides.windKph === undefined ? 8 : overrides.windKph,
      windDir: "N",
      gustKph: 12,
      uv: overrides.uv === undefined ? 2 : overrides.uv,
      precipMm: overrides.precipMm === undefined ? 0 : overrides.precipMm,
      pressureMb: 1012,
      cloudPct: 10,
      visibilityKm: overrides.visibilityKm === undefined ? 10 : overrides.visibilityKm,
      observedAt: "2026-12-20 12:00",
      severeLabel: overrides.severeLabel ?? null,
    },
    fetchedAt: "2026-12-20T12:00:00.000Z",
  };
}
