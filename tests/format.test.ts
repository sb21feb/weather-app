import { describe, expect, it } from "vitest";
import { findActiveCity, POPULAR_CITIES } from "@/lib/cities";
import {
  cityLabel,
  formatClock,
  formatLocalDateTime,
  formatNumber,
  formatTemp,
  humidityHint,
  locationSubtitle,
  providerLabel,
  uvCategory,
} from "@/lib/format";
import { sanitizeQuery, WeatherServiceError } from "@/lib/weather-server";

describe("sanitizeQuery", () => {
  it("trims and collapses whitespace", () => {
    expect(sanitizeQuery("  Delhi,   India ")).toBe("Delhi, India");
    expect(sanitizeQuery("New\tYork")).toBe("New York");
  });

  it("supports unicode city names and punctuation", () => {
    expect(sanitizeQuery("São Paulo")).toBe("São Paulo");
    expect(sanitizeQuery("St. John's")).toBe("St. John's");
    expect(sanitizeQuery("Zürich")).toBe("Zürich");
    expect(sanitizeQuery("Beijing / 北京")).toBe("Beijing / 北京");
  });

  it("rejects empty input", () => {
    try {
      sanitizeQuery("   ");
      expect.unreachable("should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(WeatherServiceError);
      expect((err as WeatherServiceError).code).toBe("EMPTY_QUERY");
      expect((err as WeatherServiceError).status).toBe(400);
    }
  });

  it("rejects non-place input and overly long input", () => {
    for (const bad of ["!!!", "12345", "<script>alert(1)</script>", "a".repeat(200)]) {
      try {
        sanitizeQuery(bad);
        expect.unreachable(`should have rejected: ${bad}`);
      } catch (err) {
        expect((err as WeatherServiceError).code).toBe("INVALID_QUERY");
      }
    }
  });

  it("strips control characters before validating", () => {
    expect(sanitizeQuery("Delhi\u0000, India")).toBe("Delhi , India");
  });
});

describe("format helpers", () => {
  it("formats numbers safely", () => {
    expect(formatNumber(21.6)).toBe("22");
    expect(formatNumber(1.55, 1)).toBe("1.6");
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(undefined)).toBe("—");
    expect(formatNumber(Number.NaN)).toBe("—");
    expect(formatTemp(21.4)).toBe("21");
    expect(formatTemp(null)).toBe("—");
  });

  it("derives human hints", () => {
    expect(humidityHint(45)).toBe("Comfortable");
    expect(humidityHint(20)).toBe("Dry");
    expect(humidityHint(90)).toBe("Muggy");
    expect(humidityHint(null)).toBe("Unavailable");
    expect(uvCategory(1)).toBe("Low");
    expect(uvCategory(4)).toBe("Moderate");
    expect(uvCategory(6)).toBe("High");
    expect(uvCategory(9)).toBe("Very high");
    expect(uvCategory(12)).toBe("Extreme");
  });

  it("formats local times without timezone shifting", () => {
    expect(formatLocalDateTime("2026-12-20 05:08")).toBe("Sun, 20 Dec · 05:08");
    expect(formatLocalDateTime("2026-12-20T15:30")).toBe("Sun, 20 Dec · 15:30");
    expect(formatLocalDateTime(null)).toBe("");
    expect(formatClock("2026-12-20 05:00")).toBe("05:00");
    expect(formatClock("garbage")).toBe("garbage");
  });

  it("builds location subtitles without repeating the city name", () => {
    expect(locationSubtitle({ name: "Delhi", region: "Delhi", country: "India" })).toBe("India");
    expect(
      locationSubtitle({ name: "Bengaluru", region: "Karnataka", country: "India" }),
    ).toBe("Karnataka, India");
    expect(locationSubtitle({ name: "Singapore", region: "", country: "Singapore" })).toBe("");
  });

  it("labels providers and simplifies queries", () => {
    expect(providerLabel("weatherapi")).toBe("WeatherAPI.com");
    expect(providerLabel("open-meteo")).toBe("Open-Meteo");
    expect(providerLabel(null)).toBe("WeatherAPI.com");
    expect(cityLabel("Delhi, India")).toBe("Delhi");
    expect(cityLabel("  ")).toBe("");
  });
});

describe("popular city matching", () => {
  it("matches resolved locations back to chips", () => {
    const delhi = findActiveCity({ name: "Delhi", country: "India", query: "Delhi, India" });
    expect(delhi?.id).toBe("delhi");
    const london = findActiveCity({
      name: "London",
      country: "United Kingdom",
      query: "London, United Kingdom",
    });
    expect(london?.id).toBe("london");
  });

  it("does not wrongly match a same-named city in another country", () => {
    expect(findActiveCity({ name: "Delhi", country: "Canada", query: "Delhi" })).toBeNull();
  });

  it("has unique ids and qualified queries", () => {
    const ids = POPULAR_CITIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(POPULAR_CITIES[0].query).toBe("Delhi, India");
    expect(POPULAR_CITIES.length).toBeGreaterThanOrEqual(4);
  });
});
