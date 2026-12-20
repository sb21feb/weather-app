import type { OverrideKey, ScoreOverride, ScoreResult } from "./scoring";
import { isWetKind, type NormalizedWeather } from "./weather";

export type RecommendationTone = "positive" | "caution" | "warning" | "info";

export interface Recommendation {
  id: string;
  title: string;
  detail: string;
  icon: string;
  tone: RecommendationTone;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

const OVERRIDE_ICONS: Record<OverrideKey, string> = {
  severe: "⛈️",
  heat: "🥵",
  cold: "🥶",
  wind: "🌬️",
  wet: "🌧️",
  humidity: "💦",
  uv: "☀️",
};

function overrideIcon(override: ScoreOverride): string {
  return OVERRIDE_ICONS[override.key] ?? "⚠️";
}

/**
 * Converts weather readings + the SKY CRED score into a short, prioritised list
 * of practical tips. Purely rule-based and deliberately advisory — it never
 * promises safety or replaces official warnings.
 */
export function buildRecommendations(
  weather: NormalizedWeather,
  score: ScoreResult,
): Recommendation[] {
  const c = weather.current;
  const temp = c.tempC;
  const feels = c.feelsLikeC ?? c.tempC;
  const uv = c.uv;
  const wind = c.windKph;
  const humidity = c.humidity;
  const precip = c.precipMm ?? 0;
  const text = c.conditionText.toLowerCase();
  const wet = isWetKind(c.kind) || precip >= 0.2;
  const snowing = c.kind === "snow" || /snow|sleet|ice pellet|blizzard/.test(text);
  const hasRain = /rain|drizzle|shower|thunder/.test(text) || (wet && !snowing);

  const severeCaps = score.overrides.filter((override) => override.cap <= 39);
  const windIsWarning = severeCaps.some((override) => override.key === "wind");

  const warnings: Recommendation[] = [];
  const sun: Recommendation[] = [];
  const clothing: Recommendation[] = [];
  const lifestyle: Recommendation[] = [];
  const outlook: Recommendation[] = [];

  // --- Overall outlook / high-priority guidance ---
  if (severeCaps.length > 0) {
    const primary = severeCaps[0];
    warnings.push({
      id: "severe-postpone",
      title: "Consider postponing outdoor activities",
      detail: `${primary.reason} If you can, wait it out and follow local official alerts.`,
      icon: overrideIcon(primary),
      tone: "warning",
    });
  } else if (score.score < 20) {
    warnings.push({
      id: "very-poor",
      title: "Stay indoors if you can",
      detail:
        "Conditions are very uncomfortable right now — keep outdoor exposure brief and dress for the weather.",
      icon: "🏠",
      tone: "warning",
    });
  } else if (score.score < 40) {
    warnings.push({
      id: "poor-short",
      title: "Keep outdoor time short",
      detail:
        "Conditions are uncomfortable right now — run essential errands, dress for the weather and take breaks inside.",
      icon: "🚶",
      tone: "caution",
    });
  } else if (score.score < 60) {
    outlook.push({
      id: "moderate",
      title: "Plan for mixed conditions",
      detail:
        score.overrides.length > 0
          ? `Outdoor plans are doable with preparation — ${score.overrides[0].label.toLowerCase()} is holding the score back.`
          : "Outdoor plans are doable with a little preparation — check the tips below before you head out.",
      icon: "🧭",
      tone: "info",
    });
  } else if (score.overrides.length > 0) {
    outlook.push({
      id: "good-with-caveat",
      title: "Good, with one caveat",
      detail: `Mostly comfortable, but ${score.overrides[0].label.toLowerCase()} keeps conditions from being ideal.`,
      icon: "🌤️",
      tone: "info",
    });
  } else {
    outlook.push({
      id: "good-outdoors",
      title: "Good weather for outdoor activities",
      detail: `SKY CRED is ${score.score}/100 (${score.rating.toLowerCase()}) — a comfortable window for a walk, commute or outdoor plans.`,
      icon: "🌤️",
      tone: "positive",
    });
  }

  // --- Rain / snow ---
  if (wet) {
    if (snowing) {
      warnings.push({
        id: "snow",
        title: "Snow is falling — dress for it",
        detail:
          "Waterproof boots, gloves and a warm hat will help far more than an umbrella. Watch for slippery paths.",
        icon: "❄️",
        tone: "caution",
      });
    } else if (hasRain) {
      warnings.push({
        id: "umbrella",
        title: "Carry an umbrella",
        detail:
          c.kind === "thunder"
            ? "Thunderstorms bring sudden showers — a compact umbrella or waterproof layer will keep you dry between breaks."
            : "Rain is falling — carry an umbrella or a waterproof layer.",
        icon: "☂️",
        tone: "caution",
      });
    }
  }

  // --- UV ---
  if (uv != null) {
    if (uv >= 8) {
      sun.push({
        id: "uv-very-high",
        title: "Avoid prolonged sun exposure",
        detail: `UV index ${fmt(uv)} is very high. Seek shade around midday and use SPF 30+ sunscreen, a hat and sunglasses.`,
        icon: "🕶️",
        tone: uv >= 11 ? "warning" : "caution",
      });
    } else if (uv >= 6) {
      sun.push({
        id: "uv-high",
        title: "Protect yourself from the sun",
        detail: `UV index ${fmt(uv)} is high — sunscreen, a hat and some shade during midday are wise.`,
        icon: "🧴",
        tone: "caution",
      });
    } else if (uv >= 3) {
      sun.push({
        id: "uv-moderate",
        title: "Some sun protection is wise",
        detail: `UV index ${fmt(uv)} is moderate — SPF 15+ and sunglasses help if you're out for a while.`,
        icon: "🧴",
        tone: "info",
      });
    }
  }

  // --- Clothing ---
  if (feels != null) {
    if (feels >= 32) {
      clothing.push({
        id: "clothing-light",
        title: "Wear light, breathable clothing",
        detail: `It feels like ${fmt(feels)}°C — loose, light fabrics and a hat will keep you more comfortable.`,
        icon: "👕",
        tone: "caution",
      });
    } else if (feels >= 26) {
      clothing.push({
        id: "clothing-warm",
        title: "Dress light",
        detail: `Feels like ${fmt(feels)}°C — light clothing is the comfortable choice.`,
        icon: "👕",
        tone: "info",
      });
    } else if (feels <= 2) {
      clothing.push({
        id: "clothing-warm-layers",
        title: "Bundle up in warm layers",
        detail: `Feels like ${fmt(feels)}°C — a warm coat, gloves and a hat will make a big difference.`,
        icon: "🧥",
        tone: "caution",
      });
    } else if (feels <= 9) {
      clothing.push({
        id: "clothing-jacket",
        title: "Wear a warm jacket",
        detail: `Feels like ${fmt(feels)}°C — layer up with a warm jacket before heading out.`,
        icon: "🧥",
        tone: "info",
      });
    } else if (feels <= 16) {
      clothing.push({
        id: "clothing-light-jacket",
        title: "Bring a light jacket",
        detail: `Feels like ${fmt(feels)}°C — a light jacket or sweater should be just right.`,
        icon: "🧥",
        tone: "info",
      });
    }
  }

  // --- Hydration, dry air & humidity ---
  if (
    (temp != null && temp >= 28) ||
    (feels != null && feels >= 28) ||
    (humidity != null && humidity >= 75 && temp != null && temp >= 24)
  ) {
    lifestyle.push({
      id: "hydrate",
      title: "Stay hydrated",
      detail:
        "Warm or humid conditions make it easier to lose fluids — keep water handy and sip regularly.",
      icon: "💧",
      tone: "info",
    });
  }
  if (humidity != null && humidity <= 25) {
    lifestyle.push({
      id: "dry-air",
      title: "Dry air about",
      detail: `Humidity is only ${fmt(humidity)}% — drink water, moisturise and take care with open flames in dry vegetation.`,
      icon: "🌵",
      tone: "info",
    });
  }
  if (humidity != null && humidity >= 88) {
    lifestyle.push({
      id: "very-humid",
      title: "It's very muggy out",
      detail: `Humidity is ${fmt(humidity)}% — light, breathable clothing and water help; air-conditioned or shaded spots are more comfortable.`,
      icon: "💦",
      tone: "caution",
    });
  }

  // --- Wind (skip if already covered by a high-priority wind warning) ---
  if (wind != null && wind >= 30 && !windIsWarning) {
    const dangerous = wind >= 65;
    lifestyle.push({
      id: "wind",
      title: dangerous ? "Avoid exposed areas" : "It's windy out",
      detail: dangerous
        ? `Winds at ${fmt(wind)} kph can bring down branches and make walking difficult. Stay clear of exposed areas and loose structures.`
        : `Winds at ${fmt(wind)} kph can make it feel cooler and catch loose items — secure your hat and light belongings.`,
      icon: "🌬️",
      tone: dangerous ? "warning" : "caution",
    });
  }

  // --- Fog / low visibility ---
  if (c.kind === "fog" || (c.visibilityKm != null && c.visibilityKm < 2)) {
    lifestyle.push({
      id: "visibility",
      title: "Low visibility",
      detail:
        "Fog or haze is reducing visibility — allow extra time and take care if driving or cycling.",
      icon: "🌫️",
      tone: "caution",
    });
  }

  const ordered = [...warnings, ...sun, ...clothing, ...lifestyle, ...outlook];
  const unique = ordered.filter(
    (item, index, arr) => arr.findIndex((other) => other.id === item.id) === index,
  );

  if (unique.length < 2) {
    unique.push({
      id: "recheck",
      title: "Recheck before you head out",
      detail: "Conditions can shift quickly — glance at the sky or refresh SKY CRED before leaving.",
      icon: "🔄",
      tone: "info",
    });
  }

  return unique.slice(0, 5);
}
