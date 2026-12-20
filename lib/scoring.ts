import { isWetKind, type NormalizedWeather } from "./weather";

/**
 * SKY CRED scoring model (v1)
 * ------------------------------------------------------------------
 * SKY CRED is a 0–100 weather-comfort indicator for outdoor plans.
 * It is NOT a financial credit score and gives no safety guarantee.
 *
 * The score is the weighted average of five sub-scores (each 0–100):
 *
 *   Temperature comfort  30%   feels-like 18–26 °C is ideal
 *   Humidity             20%   30–60 % is ideal
 *   Wind                 15%   calm to light breeze (≤ 10 kph) is ideal
 *   Precipitation        20%   0 mm is ideal, steep penalty as rain/snow rises
 *   UV exposure          15%   low UV (≤ 2) is ideal, high UV is penalised
 *
 * Comfort caps: some conditions override a favourable average so that a
 * high score never misrepresents obvious discomfort or hazard —
 *   • Severe weather (thunderstorms, heavy rain/snow, blizzards, freezing
 *     rain) caps the score at 19.
 *   • Very/extremely hot or cold feels-like temperatures cap it at 39 or 19.
 *   • Strong wind, steady/heavy precipitation and extreme humidity/UV apply
 *     proportionate caps (69 / 59 / 49 / 39 / 29 / 19).
 * The lowest cap wins; the pre-cap average is kept as `rawScore`.
 */

export const SCORE_WEIGHTS = {
  temperature: 0.3,
  humidity: 0.2,
  wind: 0.15,
  precipitation: 0.2,
  uv: 0.15,
} as const;

export type FactorKey = keyof typeof SCORE_WEIGHTS;
export type Rating = "Excellent" | "Good" | "Moderate" | "Poor" | "Very poor";
export type ScoreTone = "excellent" | "good" | "moderate" | "poor" | "verypoor";
export type FactorTone = "good" | "fair" | "poor" | "na";
export type OverrideKey = "severe" | "heat" | "cold" | "wind" | "wet" | "humidity" | "uv";

export interface ScoreFactor {
  key: FactorKey;
  label: string;
  weight: number;
  /** Sub-score 0–100, or null when the underlying reading is unavailable. */
  score: number | null;
  /** Contribution to the weighted average (score × weight), 0 when unavailable. */
  weighted: number;
  valueText: string;
  reason: string;
  tone: FactorTone;
}

export interface ScoreOverride {
  key: OverrideKey;
  label: string;
  reason: string;
  cap: number;
}

export interface ScoreResult {
  score: number;
  /** Weighted average before comfort caps were applied. */
  rawScore: number;
  rating: Rating;
  verdict: string;
  tone: ScoreTone;
  summary: string;
  factors: ScoreFactor[];
  overrides: ScoreOverride[];
  /** Share of total weight covered by available readings (0–1). */
  weightsCovered: number;
}

const clampScore = (n: number): number => Math.max(0, Math.min(100, n));

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

/** Comfort sub-score from feels-like temperature (°C). */
export function temperatureScore(tempC: number | null): number | null {
  if (tempC == null) return null;
  if (tempC >= 18 && tempC <= 26) return 100;
  if (tempC < 18) return clampScore(100 - (18 - tempC) * 6);
  return clampScore(100 - (tempC - 26) * 8);
}

export function humidityScore(humidity: number | null): number | null {
  if (humidity == null) return null;
  if (humidity >= 30 && humidity <= 60) return 100;
  if (humidity < 30) return clampScore(100 - (30 - humidity) * 2);
  return clampScore(100 - (humidity - 60) * 2.5);
}

export function windScore(windKph: number | null): number | null {
  if (windKph == null) return null;
  if (windKph <= 10) return 100;
  if (windKph <= 25) return clampScore(100 - (windKph - 10) * 2);
  if (windKph <= 45) return clampScore(70 - (windKph - 25) * 2.5);
  if (windKph <= 60) return clampScore(20 - (windKph - 45) * 1.33);
  return 0;
}

/**
 * @param precipMm current precipitation in mm
 * @param wetCondition true when the condition reports rain/snow/drizzle etc.
 *   even if the measured precipitation is ~0 — treated as 0.5 mm equivalent.
 */
export function precipitationScore(
  precipMm: number | null,
  wetCondition: boolean,
): number | null {
  if (precipMm == null && !wetCondition) return null;
  let p = Math.max(0, precipMm ?? 0);
  if (wetCondition && p < 0.2) p = 0.5;
  if (p <= 0) return 100;
  if (p < 1) return clampScore(100 - p * 70);
  if (p < 5) return clampScore(30 - (p - 1) * 6);
  if (p < 10) return clampScore(6 - (p - 5) * 1.2);
  return 0;
}

export function uvScore(uv: number | null): number | null {
  if (uv == null) return null;
  if (uv <= 2) return 100;
  if (uv <= 5) return clampScore(100 - (uv - 2) * 15);
  if (uv <= 8) return clampScore(55 - (uv - 5) * 15);
  return clampScore(10 - (uv - 8) * 5);
}

export function ratingForScore(score: number): Rating {
  if (score >= 80) return "Excellent";
  if (score >= 60) return "Good";
  if (score >= 40) return "Moderate";
  if (score >= 20) return "Poor";
  return "Very poor";
}

export function toneForScore(score: number): ScoreTone {
  switch (ratingForScore(score)) {
    case "Excellent":
      return "excellent";
    case "Good":
      return "good";
    case "Moderate":
      return "moderate";
    case "Poor":
      return "poor";
    default:
      return "verypoor";
  }
}

const VERDICTS: Record<Rating, string> = {
  Excellent: "High SKY CRED",
  Good: "Solid SKY CRED",
  Moderate: "Fair SKY CRED",
  Poor: "Low SKY CRED",
  "Very poor": "Very low SKY CRED",
};

function factorTone(score: number | null): FactorTone {
  if (score == null) return "na";
  if (score >= 75) return "good";
  if (score >= 50) return "fair";
  return "poor";
}

function temperatureReason(feels: number): string {
  const v = fmt(feels);
  if (feels >= 18 && feels <= 26) return `Feels like ${v}°C — right in the comfortable 18–26°C sweet spot.`;
  if (feels < 18) {
    if (feels >= 11) return `Feels like ${v}°C — cool; a light layer should do.`;
    if (feels >= 1) return `Feels like ${v}°C — cold; you'll want a warm jacket.`;
    return `Feels like ${v}°C — freezing; bundle up and limit time outdoors.`;
  }
  if (feels <= 32) return `Feels like ${v}°C — warm, so keep clothing light.`;
  if (feels <= 37) return `Feels like ${v}°C — hot; limit strenuous outdoor activity.`;
  return `Feels like ${v}°C — very hot; stay cool and keep outdoor time short.`;
}

function humidityReason(h: number): string {
  if (h >= 30 && h <= 60) return `${h}% humidity is in the comfortable 30–60% range.`;
  if (h < 30) return `${h}% humidity is quite dry — expect dry skin and thirst.`;
  if (h <= 70) return `${h}% humidity feels a little muggy.`;
  if (h <= 80) return `${h}% humidity feels muggy and sticky.`;
  if (h <= 87) return `${h}% humidity is oppressive — sweat struggles to evaporate.`;
  return `${h}% humidity is close to saturation — the air feels heavy and sticky.`;
}

function windReason(w: number): string {
  const v = fmt(w);
  if (w < 1) return "Winds are calm right now.";
  if (w <= 10) return `A light ${v} kph breeze — barely noticeable.`;
  if (w <= 25) return `${v} kph winds are a fresh breeze — pleasant for most plans.`;
  if (w <= 40) return `${v} kph winds are breezy — hold onto hats and light items.`;
  if (w <= 60) return `${v} kph winds are strong — expect resistance when walking or cycling.`;
  return `${v} kph winds are very strong — avoid exposed areas.`;
}

function precipitationReason(
  effectiveMm: number,
  wetAssumed: boolean,
  conditionText: string,
): string {
  if (effectiveMm <= 0) return "No precipitation is falling right now.";
  const v = fmt(effectiveMm);
  if (wetAssumed) {
    return `Conditions are wet (${conditionText.toLowerCase()}), treated as light precipitation (${v} mm equivalent).`;
  }
  if (effectiveMm < 1) return `Light precipitation (${v} mm) is falling — expect damp conditions.`;
  if (effectiveMm < 5) return `${v} mm of precipitation is falling — wet weather; an umbrella is wise.`;
  if (effectiveMm < 10) return `${v} mm of precipitation is falling — heavy, soggy conditions.`;
  return `${v} mm of precipitation is falling — very heavy precipitation.`;
}

function uvReason(uv: number): string {
  const v = fmt(uv);
  if (uv <= 2) return `UV index ${v} is low — no special protection needed.`;
  if (uv <= 5) return `UV index ${v} is moderate — some sun protection helps.`;
  if (uv <= 7) return `UV index ${v} is high — use sun protection outdoors.`;
  if (uv <= 10) return `UV index ${v} is very high — limit midday sun.`;
  return `UV index ${v} is extreme — avoid prolonged sun exposure.`;
}

function buildOverrideList(c: NormalizedWeather["current"]): ScoreOverride[] {
  const list: ScoreOverride[] = [];
  const feels = c.feelsLikeC ?? c.tempC;

  // 1. Severe weather overrides everything else.
  if (c.severeLabel) {
    list.push({
      key: "severe",
      label: c.severeLabel,
      reason: `${c.severeLabel} reported at the location — severe weather overrides the comfort average.`,
      cap: 19,
    });
    return list;
  }

  // 2. Temperature extremes (feels-like).
  if (feels != null) {
    if (feels >= 42) {
      list.push({
        key: "heat",
        label: "Extreme heat",
        reason: `Feels-like temperature is ${fmt(feels)}°C — extreme heat is dangerous for outdoor activity.`,
        cap: 19,
      });
    } else if (feels >= 38) {
      list.push({
        key: "heat",
        label: "Very hot",
        reason: `Feels-like temperature is ${fmt(feels)}°C — very hot conditions limit outdoor comfort.`,
        cap: 39,
      });
    } else if (feels >= 33) {
      list.push({
        key: "heat",
        label: "Hot",
        reason: `Feels-like temperature is ${fmt(feels)}°C — heat makes outdoor activity uncomfortable.`,
        cap: 59,
      });
    }

    if (feels <= -18) {
      list.push({
        key: "cold",
        label: "Extreme cold",
        reason: `Feels-like temperature is ${fmt(feels)}°C — extreme cold is dangerous for outdoor activity.`,
        cap: 19,
      });
    } else if (feels <= -10) {
      list.push({
        key: "cold",
        label: "Very cold",
        reason: `Feels-like temperature is ${fmt(feels)}°C — very cold conditions limit outdoor comfort.`,
        cap: 39,
      });
    } else if (feels <= 0) {
      list.push({
        key: "cold",
        label: "Freezing",
        reason: `Feels-like temperature is ${fmt(feels)}°C — freezing conditions make time outdoors uncomfortable.`,
        cap: 59,
      });
    }
  }

  // 3. Wind.
  if (c.windKph != null) {
    if (c.windKph >= 85) {
      list.push({
        key: "wind",
        label: "Damaging winds",
        reason: `Winds at ${fmt(c.windKph)} kph are strong enough to be hazardous.`,
        cap: 19,
      });
    } else if (c.windKph >= 65) {
      list.push({
        key: "wind",
        label: "Very strong winds",
        reason: `Winds at ${fmt(c.windKph)} kph make walking and cycling difficult.`,
        cap: 39,
      });
    } else if (c.windKph >= 50) {
      list.push({
        key: "wind",
        label: "Strong winds",
        reason: `Winds at ${fmt(c.windKph)} kph make it feel blustery and uncomfortable.`,
        cap: 59,
      });
    } else if (c.windKph >= 40) {
      list.push({
        key: "wind",
        label: "Windy",
        reason: `Winds at ${fmt(c.windKph)} kph are breezy enough to disrupt outdoor plans.`,
        cap: 69,
      });
    }
  }

  // 4. Wet weather — measured precipitation, or a wet condition with no measured amount.
  const measured = c.precipMm != null && c.precipMm >= 0.2 ? c.precipMm : null;
  const wetAmount = measured ?? (isWetKind(c.kind) ? 0.2 : null);
  if (wetAmount != null) {
    if (wetAmount >= 8) {
      list.push({
        key: "wet",
        label: "Heavy precipitation",
        reason: `${fmt(wetAmount)} mm of precipitation is falling — heavy rain or snow rules out comfortable time outdoors.`,
        cap: 29,
      });
    } else if (wetAmount >= 4) {
      list.push({
        key: "wet",
        label: "Steady precipitation",
        reason: `${fmt(wetAmount)} mm of precipitation is falling — conditions are wet and uncomfortable.`,
        cap: 39,
      });
    } else if (wetAmount >= 1) {
      list.push({
        key: "wet",
        label: "Wet weather",
        reason: `${fmt(wetAmount)} mm of precipitation is falling — wet weather limits outdoor comfort.`,
        cap: 49,
      });
    } else if (measured != null) {
      list.push({
        key: "wet",
        label: "Light precipitation",
        reason: `Light precipitation (${fmt(wetAmount)} mm) is falling — expect damp conditions.`,
        cap: 59,
      });
    } else {
      list.push({
        key: "wet",
        label: "Wet conditions",
        reason: `Conditions are wet (${c.conditionText.toLowerCase()}) — expect damp, unsettled weather.`,
        cap: 69,
      });
    }
  }

  // 5. Very high humidity.
  if (c.humidity != null && c.humidity >= 88) {
    list.push({
      key: "humidity",
      label: "Very humid",
      reason: `${fmt(c.humidity)}% humidity is close to saturation — the air feels muggy and sticky.`,
      cap: 69,
    });
  }

  // 6. Extreme UV.
  if (c.uv != null && c.uv >= 11) {
    list.push({
      key: "uv",
      label: "Extreme UV",
      reason: `UV index ${fmt(c.uv)} is extreme — unprotected skin can burn quickly.`,
      cap: 49,
    });
  }

  return list;
}

function buildSummary(
  rating: Rating,
  factors: ScoreFactor[],
  overrides: ScoreOverride[],
): string {
  if (overrides.length > 0) {
    const primary = overrides[0];
    return `One or more conditions cap the score — ${primary.label.toLowerCase()} is the main concern right now, so check the tips below before heading out.`;
  }

  const lead: Record<Rating, string> = {
    Excellent:
      "The sky is in great shape — comfortable all around and a great window to head outside.",
    Good: "Mostly comfortable out there, with one or two things to keep in mind.",
    Moderate: "Mixed conditions — fine for short trips with a little preparation.",
    Poor: "Uncomfortable conditions — keep outdoor time brief and plan around the weather.",
    "Very poor": "Rough conditions — staying indoors is the comfortable call.",
  };

  let text = lead[rating];
  const available = factors.filter((f): f is ScoreFactor & { score: number } => f.score != null);
  const weakest = [...available].sort((a, b) => a.score - b.score || b.weight - a.weight)[0];
  if (weakest && weakest.score < 75) {
    text += ` Biggest drag: ${weakest.label.toLowerCase()} (${weakest.valueText}, ${weakest.score}/100).`;
  }
  return text;
}

export function computeSkyCred(weather: NormalizedWeather): ScoreResult {
  const c = weather.current;
  const wet = isWetKind(c.kind);
  const feels = c.feelsLikeC ?? c.tempC;

  // --- Temperature comfort (30%) — scored on feels-like temperature ---
  const tempScore = temperatureScore(feels);
  // --- Humidity (20%) ---
  const humScore = humidityScore(c.humidity);
  // --- Wind (15%) ---
  const wind = windScore(c.windKph);
  // --- Precipitation (20%) ---
  let effectivePrecip = Math.max(0, c.precipMm ?? 0);
  let wetAssumed = false;
  if (wet && (c.precipMm == null || c.precipMm < 0.2)) {
    effectivePrecip = 0.5;
    wetAssumed = true;
  }
  const precipScore = precipitationScore(
    c.precipMm == null ? (wet ? 0 : null) : c.precipMm,
    wet,
  );
  // --- UV (15%) ---
  const uv = uvScore(c.uv);

  const factors: ScoreFactor[] = [
    {
      key: "temperature",
      label: "Temperature comfort",
      weight: SCORE_WEIGHTS.temperature,
      score: tempScore,
      weighted: tempScore == null ? 0 : tempScore * SCORE_WEIGHTS.temperature,
      valueText: feels == null ? "—" : `${fmt(feels)}°C`,
      reason: feels == null ? "Temperature reading unavailable." : temperatureReason(feels),
      tone: factorTone(tempScore),
    },
    {
      key: "humidity",
      label: "Humidity",
      weight: SCORE_WEIGHTS.humidity,
      score: humScore,
      weighted: humScore == null ? 0 : humScore * SCORE_WEIGHTS.humidity,
      valueText: c.humidity == null ? "—" : `${fmt(c.humidity)}%`,
      reason: c.humidity == null ? "Humidity reading unavailable." : humidityReason(c.humidity),
      tone: factorTone(humScore),
    },
    {
      key: "wind",
      label: "Wind conditions",
      weight: SCORE_WEIGHTS.wind,
      score: wind,
      weighted: wind == null ? 0 : wind * SCORE_WEIGHTS.wind,
      valueText: c.windKph == null ? "—" : `${fmt(c.windKph)} kph`,
      reason: c.windKph == null ? "Wind reading unavailable." : windReason(c.windKph),
      tone: factorTone(wind),
    },
    {
      key: "precipitation",
      label: "Precipitation",
      weight: SCORE_WEIGHTS.precipitation,
      score: precipScore,
      weighted: precipScore == null ? 0 : precipScore * SCORE_WEIGHTS.precipitation,
      valueText: precipScore == null ? "—" : `${fmt(effectivePrecip)} mm`,
      reason:
        precipScore == null
          ? "Precipitation reading unavailable."
          : precipitationReason(effectivePrecip, wetAssumed, c.conditionText),
      tone: factorTone(precipScore),
    },
    {
      key: "uv",
      label: "UV exposure",
      weight: SCORE_WEIGHTS.uv,
      score: uv,
      weighted: uv == null ? 0 : uv * SCORE_WEIGHTS.uv,
      valueText: c.uv == null ? "—" : fmt(c.uv),
      reason: c.uv == null ? "UV index unavailable." : uvReason(c.uv),
      tone: factorTone(uv),
    },
  ];

  const weightsCovered = factors.reduce((sum, f) => sum + (f.score == null ? 0 : f.weight), 0);
  const overrides = buildOverrideList(c);
  const cap = overrides.length > 0 ? Math.min(...overrides.map((o) => o.cap)) : 100;

  if (weightsCovered === 0) {
    const score = Math.min(50, cap);
    const rating = ratingForScore(score);
    return {
      score,
      rawScore: 50,
      rating,
      verdict: VERDICTS[rating],
      tone: toneForScore(score),
      summary:
        overrides.length > 0
          ? buildSummary(rating, factors, overrides)
          : "Not enough weather data to score the sky right now — check back once readings are available.",
      factors,
      overrides,
      weightsCovered: 0,
    };
  }

  const rawScore = Math.round(
    factors.reduce((sum, f) => sum + (f.score == null ? 0 : f.weighted), 0) / weightsCovered,
  );
  const score = Math.max(0, Math.min(100, Math.min(rawScore, cap)));
  const rating = ratingForScore(score);

  return {
    score,
    rawScore,
    rating,
    verdict: VERDICTS[rating],
    tone: toneForScore(score),
    summary: buildSummary(rating, factors, overrides),
    factors,
    overrides,
    weightsCovered: Math.round(weightsCovered * 100) / 100,
  };
}
