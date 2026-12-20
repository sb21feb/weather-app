import { describe, expect, it } from "vitest";
import {
  classifyWeatherApiCondition,
  classifyWmoCode,
  compassDirection,
  normalizeOpenMeteo,
  normalizeWeatherApi,
} from "@/lib/weather";

const weatherApiSample = {
  location: {
    name: "Delhi",
    region: "Delhi",
    country: "India",
    lat: 28.65,
    lon: 77.23,
    tz_id: "Asia/Kolkata",
    localtime_epoch: 1797761297,
    localtime: "2026-12-20 15:30",
  },
  current: {
    last_updated_epoch: 1797760800,
    last_updated: "2026-12-20 15:15",
    temp_c: 21,
    temp_f: 69.8,
    is_day: 1,
    condition: { text: "Sunny", icon: "//cdn.weatherapi.com/weather/64x64/day/113.png", code: 1000 },
    wind_mph: 7.5,
    wind_kph: 12.0,
    wind_degree: 250,
    wind_dir: "WSW",
    pressure_mb: 1014,
    precip_mm: 0,
    humidity: 42,
    cloud: 5,
    feelslike_c: 21,
    uv: 4,
    gust_kph: 18.4,
    vis_km: 10,
  },
};

describe("WeatherAPI condition classification", () => {
  it("maps common codes", () => {
    expect(classifyWeatherApiCondition(1000, "Sunny")).toEqual({ kind: "clear", severeLabel: null });
    expect(classifyWeatherApiCondition(1003, "Partly cloudy")).toEqual({
      kind: "partly",
      severeLabel: null,
    });
    expect(classifyWeatherApiCondition(1006, "Cloudy")).toEqual({ kind: "cloudy", severeLabel: null });
    expect(classifyWeatherApiCondition(1135, "Mist")).toEqual({ kind: "fog", severeLabel: null });
    expect(classifyWeatherApiCondition(1153, "Light drizzle")).toEqual({
      kind: "drizzle",
      severeLabel: null,
    });
    expect(classifyWeatherApiCondition(1183, "Light rain")).toEqual({
      kind: "rain",
      severeLabel: null,
    });
  });

  it("flags severe conditions", () => {
    expect(classifyWeatherApiCondition(1087, "Thundery outbreaks possible")).toEqual({
      kind: "thunder",
      severeLabel: "Thunderstorms",
    });
    expect(classifyWeatherApiCondition(1195, "Heavy rain")).toEqual({
      kind: "rain",
      severeLabel: "Heavy rain",
    });
    expect(classifyWeatherApiCondition(1117, "Blizzard")).toEqual({
      kind: "snow",
      severeLabel: "Blizzard",
    });
    expect(classifyWeatherApiCondition(1201, "Moderate or heavy freezing rain")).toEqual({
      kind: "sleet",
      severeLabel: "Freezing rain",
    });
  });

  it("falls back to condition text for unmapped codes", () => {
    expect(classifyWeatherApiCondition(9999, "Smoky haze")).toEqual({
      kind: "fog",
      severeLabel: null,
    });
    expect(classifyWeatherApiCondition(null, "Patchy light rain with thunder")).toEqual({
      kind: "thunder",
      severeLabel: "Thunderstorms",
    });
    expect(classifyWeatherApiCondition(null, "Overcast")).toEqual({
      kind: "cloudy",
      severeLabel: null,
    });
    expect(classifyWeatherApiCondition(null, "Partly cloudy")).toEqual({
      kind: "partly",
      severeLabel: null,
    });
  });
});

describe("normalizeWeatherApi", () => {
  it("normalizes a valid response and keeps units in metric", () => {
    const result = normalizeWeatherApi(weatherApiSample, "Delhi, India");
    expect(result.provider).toBe("weatherapi");
    expect(result.query).toBe("Delhi, India");
    expect(result.location).toMatchObject({
      name: "Delhi",
      region: "Delhi",
      country: "India",
      timezone: "Asia/Kolkata",
      localTime: "2026-12-20 15:30",
    });
    expect(result.current).toMatchObject({
      tempC: 21,
      feelsLikeC: 21,
      conditionText: "Sunny",
      conditionCode: 1000,
      kind: "clear",
      isDay: true,
      humidity: 42,
      windKph: 12,
      windDir: "WSW",
      gustKph: 18.4,
      uv: 4,
      precipMm: 0,
      pressureMb: 1014,
      cloudPct: 5,
      visibilityKm: 10,
      observedAt: "2026-12-20 15:15",
      severeLabel: null,
    });
  });

  it("handles night and missing fields without throwing", () => {
    const partial = {
      location: { name: "Nowhere" },
      current: { is_day: 0, condition: { text: "Clear", code: 1000 } },
    };
    const result = normalizeWeatherApi(partial, "Nowhere");
    expect(result.current.isDay).toBe(false);
    expect(result.current.tempC).toBeNull();
    expect(result.current.humidity).toBeNull();
    expect(result.current.uv).toBeNull();
    expect(result.current.windKph).toBeNull();
    expect(result.current.precipMm).toBeNull();
    expect(result.location.region).toBe("");
  });

  it("rejects malformed responses", () => {
    expect(() => normalizeWeatherApi(null, "x")).toThrow();
    expect(() => normalizeWeatherApi({ location: {}, current: {} }, "x")).toThrow();
  });
});

describe("Open-Meteo fallback mapping", () => {
  it("maps WMO codes to readable conditions", () => {
    expect(classifyWmoCode(0)).toEqual({ text: "Clear sky", kind: "clear", severeLabel: null });
    expect(classifyWmoCode(3)).toEqual({ text: "Overcast", kind: "cloudy", severeLabel: null });
    expect(classifyWmoCode(45).kind).toBe("fog");
    expect(classifyWmoCode(61).kind).toBe("rain");
    expect(classifyWmoCode(65)).toMatchObject({ kind: "rain", severeLabel: "Heavy rain" });
    expect(classifyWmoCode(75)).toMatchObject({ kind: "snow", severeLabel: "Heavy snow" });
    expect(classifyWmoCode(95)).toMatchObject({ kind: "thunder", severeLabel: "Thunderstorms" });
    expect(classifyWmoCode(999)).toMatchObject({ kind: "cloudy" });
  });

  it("normalizes geocoding + forecast data", () => {
    const forecast = {
      timezone: "Asia/Kolkata",
      current: {
        time: "2026-12-20T15:30",
        temperature_2m: 19.9,
        relative_humidity_2m: 56,
        apparent_temperature: 19.9,
        is_day: 1,
        precipitation: 0,
        weather_code: 3,
        cloud_cover: 99,
        pressure_msl: 1017.2,
        wind_speed_10m: 2.2,
        wind_direction_10m: 250,
        wind_gusts_10m: 13.3,
        uv_index: 1.55,
      },
    };
    const result = normalizeOpenMeteo(
      {
        name: "Delhi",
        latitude: 28.65,
        longitude: 77.23,
        country: "India",
        admin1: "National Capital Territory of Delhi",
        timezone: "Asia/Kolkata",
      },
      forecast,
      "Delhi, India",
    );
    expect(result.provider).toBe("open-meteo");
    expect(result.location).toMatchObject({
      name: "Delhi",
      region: "National Capital Territory of Delhi",
      country: "India",
      localTime: "2026-12-20 15:30",
    });
    expect(result.current).toMatchObject({
      tempC: 19.9,
      feelsLikeC: 19.9,
      conditionText: "Overcast",
      kind: "cloudy",
      isDay: true,
      humidity: 56,
      windKph: 2.2,
      windDir: "WSW",
      uv: 1.55,
      precipMm: 0,
      visibilityKm: null,
    });
  });

  it("rejects malformed forecast data", () => {
    expect(() =>
      normalizeOpenMeteo({ name: "X", latitude: 0, longitude: 0 }, {}, "X"),
    ).toThrow();
  });
});

describe("compassDirection", () => {
  it("converts bearings to 16-point compass directions", () => {
    expect(compassDirection(0)).toBe("N");
    expect(compassDirection(45)).toBe("NE");
    expect(compassDirection(90)).toBe("E");
    expect(compassDirection(180)).toBe("S");
    expect(compassDirection(250)).toBe("WSW");
    expect(compassDirection(270)).toBe("W");
    expect(compassDirection(360)).toBe("N");
    expect(compassDirection(-90)).toBe("W");
  });
});
