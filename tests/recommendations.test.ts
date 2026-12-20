import { describe, expect, it } from "vitest";
import { buildRecommendations } from "@/lib/recommendations";
import { computeSkyCred } from "@/lib/scoring";
import { makeWeather } from "./helpers";

function recsFor(overrides: Parameters<typeof makeWeather>[0]) {
  const weather = makeWeather(overrides);
  const score = computeSkyCred(weather);
  return { score, recs: buildRecommendations(weather, score) };
}

describe("buildRecommendations", () => {
  it("recommends going outdoors for ideal weather", () => {
    const { recs } = recsFor({});
    expect(recs.map((r) => r.id)).toContain("good-outdoors");
    expect(recs[0].tone).toBe("positive");
    expect(recs.length).toBeGreaterThanOrEqual(2);
    expect(recs.length).toBeLessThanOrEqual(5);
  });

  it("prioritises postponing plans during very hot conditions", () => {
    const { score, recs } = recsFor({
      tempC: 36,
      feelsLikeC: 40,
      humidity: 80,
      windKph: 10,
      uv: 3,
    });
    expect(score.score).toBe(39);
    expect(recs[0].id).toBe("severe-postpone");
    expect(recs[0].tone).toBe("warning");
    expect(recs[0].icon).toBe("🥵");
    expect(recs.map((r) => r.id)).toContain("hydrate");
    expect(recs.map((r) => r.id)).toContain("clothing-light");
    expect(recs.map((r) => r.id)).not.toContain("good-outdoors");
  });

  it("tells you to carry an umbrella when rain is falling", () => {
    const { recs } = recsFor({
      kind: "rain",
      conditionText: "Light rain",
      precipMm: 0.6,
      tempC: 22,
      feelsLikeC: 22,
    });
    expect(recs.map((r) => r.id)).toContain("umbrella");
    expect(recs.map((r) => r.id)).not.toContain("good-outdoors");
  });

  it("switches to snow advice when snow is falling", () => {
    const { recs } = recsFor({
      kind: "snow",
      conditionText: "Moderate snow",
      precipMm: 1.5,
      tempC: 1,
      feelsLikeC: 1,
      humidity: 80,
    });
    expect(recs.map((r) => r.id)).toContain("snow");
    expect(recs.map((r) => r.id)).not.toContain("umbrella");
  });

  it("adds sun protection for high UV", () => {
    const { recs } = recsFor({ uv: 9, tempC: 24, feelsLikeC: 24 });
    const sun = recs.find((r) => r.id === "uv-very-high");
    expect(sun).toBeDefined();
    expect(sun?.title).toBe("Avoid prolonged sun exposure");
    expect(sun?.tone).toBe("caution");
  });

  it("adds warm-clothing advice for cold feels-like temperatures", () => {
    const { recs } = recsFor({ tempC: 4, feelsLikeC: 0, humidity: 70, windKph: 15, uv: 1 });
    expect(recs.map((r) => r.id)).toContain("clothing-warm-layers");
  });

  it("warns about low visibility in fog", () => {
    const { recs } = recsFor({
      kind: "fog",
      conditionText: "Fog",
      humidity: 96,
      windKph: 2,
      uv: 0,
      visibilityKm: 0.5,
    });
    expect(recs.map((r) => r.id)).toContain("visibility");
    expect(recs.map((r) => r.id)).not.toContain("good-outdoors");
  });

  it("never returns more than five tips and always returns at least one", () => {
    const scenarios: Parameters<typeof makeWeather>[0][] = [
      {},
      { tempC: 34, feelsLikeC: 39, humidity: 92, windKph: 55, uv: 11, precipMm: 6 },
      { tempC: -15, feelsLikeC: -20, humidity: 20, windKph: 40, uv: 0 },
      { kind: "thunder", conditionText: "Thunderstorm", severeLabel: "Thunderstorms", precipMm: 2, windKph: 70 },
    ];
    for (const scenario of scenarios) {
      const { recs } = recsFor(scenario);
      expect(recs.length).toBeGreaterThanOrEqual(1);
      expect(recs.length).toBeLessThanOrEqual(5);
      const ids = recs.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
