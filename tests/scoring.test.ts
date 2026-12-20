import { describe, expect, it } from "vitest";
import {
  SCORE_WEIGHTS,
  computeSkyCred,
  humidityScore,
  precipitationScore,
  ratingForScore,
  temperatureScore,
  toneForScore,
  uvScore,
  windScore,
} from "@/lib/scoring";
import { makeWeather } from "./helpers";

describe("factor sub-scores", () => {
  it("keeps the PRD weight distribution (sums to 100%)", () => {
    const total = Object.values(SCORE_WEIGHTS).reduce((sum, w) => sum + w, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  it("scores temperature comfort around an 18–26°C feels-like band", () => {
    expect(temperatureScore(18)).toBe(100);
    expect(temperatureScore(22)).toBe(100);
    expect(temperatureScore(26)).toBe(100);
    expect(temperatureScore(10)).toBe(52);
    expect(temperatureScore(0)).toBe(0);
    expect(temperatureScore(30)).toBe(68);
    expect(temperatureScore(33)).toBe(44);
    expect(temperatureScore(40)).toBe(0);
    expect(temperatureScore(null)).toBeNull();
  });

  it("scores humidity comfort between 30% and 60%", () => {
    expect(humidityScore(30)).toBe(100);
    expect(humidityScore(60)).toBe(100);
    expect(humidityScore(20)).toBe(80);
    expect(humidityScore(70)).toBe(75);
    expect(humidityScore(80)).toBe(50);
    expect(humidityScore(90)).toBe(25);
    expect(humidityScore(100)).toBe(0);
    expect(humidityScore(null)).toBeNull();
  });

  it("scores wind, with calm to light breeze ideal", () => {
    expect(windScore(0)).toBe(100);
    expect(windScore(10)).toBe(100);
    expect(windScore(20)).toBe(80);
    expect(windScore(25)).toBe(70);
    expect(windScore(35)).toBe(45);
    expect(windScore(45)).toBe(20);
    expect(windScore(70)).toBe(0);
    expect(windScore(null)).toBeNull();
  });

  it("penalises precipitation steeply and treats wet conditions as 0.5 mm", () => {
    expect(precipitationScore(0, false)).toBe(100);
    expect(precipitationScore(null, false)).toBeNull();
    expect(precipitationScore(0.5, false)).toBe(65);
    expect(precipitationScore(0, true)).toBe(65);
    expect(precipitationScore(1, false)).toBe(30);
    expect(precipitationScore(3, false)).toBe(18);
    expect(precipitationScore(5, false)).toBe(6);
    expect(precipitationScore(10, false)).toBe(0);
    expect(precipitationScore(25, false)).toBe(0);
  });

  it("scores UV exposure with low UV ideal", () => {
    expect(uvScore(0)).toBe(100);
    expect(uvScore(2)).toBe(100);
    expect(uvScore(3)).toBe(85);
    expect(uvScore(5)).toBe(55);
    expect(uvScore(8)).toBe(10);
    expect(uvScore(11)).toBe(0);
    expect(uvScore(null)).toBeNull();
  });
});

describe("rating bands", () => {
  it("matches the PRD bands", () => {
    expect(ratingForScore(100)).toBe("Excellent");
    expect(ratingForScore(80)).toBe("Excellent");
    expect(ratingForScore(79)).toBe("Good");
    expect(ratingForScore(60)).toBe("Good");
    expect(ratingForScore(59)).toBe("Moderate");
    expect(ratingForScore(40)).toBe("Moderate");
    expect(ratingForScore(39)).toBe("Poor");
    expect(ratingForScore(20)).toBe("Poor");
    expect(ratingForScore(19)).toBe("Very poor");
    expect(ratingForScore(0)).toBe("Very poor");
  });

  it("maps scores to tones", () => {
    expect(toneForScore(85)).toBe("excellent");
    expect(toneForScore(65)).toBe("good");
    expect(toneForScore(45)).toBe("moderate");
    expect(toneForScore(25)).toBe("poor");
    expect(toneForScore(5)).toBe("verypoor");
  });
});

describe("computeSkyCred", () => {
  it("gives a perfect 100 for ideal weather with no caps", () => {
    const result = computeSkyCred(makeWeather());
    expect(result.score).toBe(100);
    expect(result.rawScore).toBe(100);
    expect(result.rating).toBe("Excellent");
    expect(result.verdict).toBe("High SKY CRED");
    expect(result.overrides).toHaveLength(0);
    expect(result.factors).toHaveLength(5);
    expect(result.factors.every((f) => f.score === 100)).toBe(true);
    expect(result.weightsCovered).toBe(1);
  });

  it("caps a hot, humid city at Moderate even when other factors are fine", () => {
    const result = computeSkyCred(
      makeWeather({ tempC: 31, feelsLikeC: 36, humidity: 70, windKph: 12, uv: 2.5 }),
    );
    expect(result.rawScore).toBe(69);
    expect(result.score).toBe(59);
    expect(result.rating).toBe("Moderate");
    expect(result.overrides.map((o) => o.key)).toEqual(["heat"]);
    expect(result.overrides[0].cap).toBe(59);
    expect(result.summary.toLowerCase()).toContain("cap");
  });

  it("scores a cool, overcast day as Moderate", () => {
    const result = computeSkyCred(
      makeWeather({
        tempC: 7.1,
        feelsLikeC: 5,
        humidity: 85,
        windKph: 26,
        uv: 0.1,
        precipMm: 0.02,
        kind: "cloudy",
        conditionText: "Overcast",
      }),
    );
    expect(result.score).toBe(59);
    expect(result.rating).toBe("Moderate");
    expect(result.overrides).toHaveLength(0);
  });

  it("caps severe weather at 19 regardless of a strong average", () => {
    const result = computeSkyCred(
      makeWeather({
        kind: "thunder",
        conditionText: "Thunderstorm",
        severeLabel: "Thunderstorms",
        precipMm: 0,
      }),
    );
    expect(result.rawScore).toBeGreaterThan(80);
    expect(result.score).toBe(19);
    expect(result.rating).toBe("Very poor");
    expect(result.tone).toBe("verypoor");
    expect(result.overrides[0].key).toBe("severe");
    expect(result.overrides[0].cap).toBe(19);
  });

  it("caps heavy rain, very hot and very cold conditions", () => {
    const heavyRain = computeSkyCred(
      makeWeather({ kind: "rain", conditionText: "Moderate rain", precipMm: 9 }),
    );
    expect(heavyRain.score).toBe(29);
    expect(heavyRain.overrides[0]).toMatchObject({ key: "wet", cap: 29 });

    const veryHot = computeSkyCred(
      makeWeather({ tempC: 39, feelsLikeC: 41, humidity: 25, uv: 1 }),
    );
    expect(veryHot.score).toBe(39);
    expect(veryHot.overrides[0]).toMatchObject({ key: "heat", cap: 39 });

    const veryCold = computeSkyCred(
      makeWeather({ tempC: -12, feelsLikeC: -13, humidity: 50, windKph: 5, uv: 0 }),
    );
    expect(veryCold.score).toBe(39);
    expect(veryCold.overrides[0]).toMatchObject({ key: "cold", cap: 39 });
  });

  it("caps extreme UV, strong wind and light drizzle at proportionate levels", () => {
    const extremeUv = computeSkyCred(makeWeather({ uv: 12 }));
    expect(extremeUv.score).toBe(49);
    expect(extremeUv.overrides[0]).toMatchObject({ key: "uv", cap: 49 });

    const gale = computeSkyCred(makeWeather({ windKph: 70 }));
    expect(gale.score).toBe(39);
    expect(gale.overrides[0]).toMatchObject({ key: "wind", cap: 39 });

    const drizzle = computeSkyCred(
      makeWeather({ kind: "drizzle", conditionText: "Light drizzle", precipMm: 0 }),
    );
    expect(drizzle.score).toBe(69);
    expect(drizzle.overrides[0]).toMatchObject({ key: "wet", cap: 69 });
    expect(drizzle.rating).toBe("Good");
  });

  it("takes the lowest cap when several apply", () => {
    const result = computeSkyCred(
      makeWeather({ tempC: -16, feelsLikeC: -20, windKph: 90, uv: 12 }),
    );
    expect(result.score).toBe(19);
    expect(result.overrides.map((o) => o.key)).toEqual(["cold", "wind", "uv"]);
  });

  it("re-normalises weights when readings are missing", () => {
    const result = computeSkyCred(makeWeather({ humidity: null, windKph: null }));
    expect(result.weightsCovered).toBe(0.65);
    expect(result.score).toBe(100);
    expect(result.factors.find((f) => f.key === "humidity")?.score).toBeNull();
    expect(result.factors.find((f) => f.key === "humidity")?.tone).toBe("na");
  });

  it("handles a response with no usable readings gracefully", () => {
    const result = computeSkyCred(
      makeWeather({
        tempC: null,
        feelsLikeC: null,
        humidity: null,
        windKph: null,
        uv: null,
        precipMm: null,
        kind: "cloudy",
        conditionText: "Cloudy",
      }),
    );
    expect(result.weightsCovered).toBe(0);
    expect(result.score).toBe(50);
    expect(result.rating).toBe("Moderate");
    expect(result.summary).toContain("Not enough weather data");
  });

  it("still applies severe caps when readings are missing", () => {
    const result = computeSkyCred(
      makeWeather({
        tempC: null,
        feelsLikeC: null,
        humidity: null,
        windKph: null,
        uv: null,
        precipMm: null,
        kind: "thunder",
        conditionText: "Thunderstorm",
        severeLabel: "Thunderstorms",
      }),
    );
    expect(result.score).toBe(19);
    expect(result.rating).toBe("Very poor");
  });

  it("produces score within 0–100 for a spread of realistic inputs", () => {
    const cases = [
      { tempC: 21, feelsLikeC: 21 },
      { tempC: 35, feelsLikeC: 42, humidity: 65 },
      { tempC: -5, feelsLikeC: -12, windKph: 20 },
      { tempC: 27, feelsLikeC: 29, humidity: 88, windKph: 9, uv: 7, precipMm: 0 },
      { kind: "snow" as const, conditionText: "Heavy snow", severeLabel: "Heavy snow", precipMm: 4 },
      { kind: "fog" as const, conditionText: "Fog", humidity: 96, windKph: 2, uv: 0, visibilityKm: 0.5 },
    ];
    for (const c of cases) {
      const result = computeSkyCred(makeWeather(c));
      expect(Number.isInteger(result.score)).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
      expect(result.score).toBeLessThanOrEqual(result.rawScore);
      expect(result.factors).toHaveLength(5);
      expect(result.summary.length).toBeGreaterThan(10);
    }
  });
});
