export type Provider = "weatherapi" | "open-meteo";

export type WeatherKind =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "sleet"
  | "snow"
  | "thunder";

export interface NormalizedWeather {
  provider: Provider;
  query: string;
  location: {
    name: string;
    region: string;
    country: string;
    lat: number | null;
    lon: number | null;
    timezone: string | null;
    localTime: string | null;
  };
  current: {
    tempC: number | null;
    feelsLikeC: number | null;
    conditionText: string;
    conditionCode: number | null;
    kind: WeatherKind;
    isDay: boolean;
    humidity: number | null;
    windKph: number | null;
    windDir: string | null;
    gustKph: number | null;
    uv: number | null;
    precipMm: number | null;
    pressureMb: number | null;
    cloudPct: number | null;
    visibilityKm: number | null;
    observedAt: string | null;
    severeLabel: string | null;
  };
  fetchedAt: string;
}

export interface OpenMeteoPlace {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
  timezone?: string;
}

const WET_KINDS: ReadonlySet<WeatherKind> = new Set([
  "drizzle",
  "rain",
  "sleet",
  "snow",
  "thunder",
]);

/** True when the current condition involves falling precipitation. */
export function isWetKind(kind: WeatherKind): boolean {
  return WET_KINDS.has(kind);
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** 16-point compass direction from wind bearing in degrees. */
export function compassDirection(degrees: number): string {
  const dirs = [
    "N",
    "NNE",
    "NE",
    "ENE",
    "E",
    "ESE",
    "SE",
    "SSE",
    "S",
    "SSW",
    "SW",
    "WSW",
    "W",
    "WNW",
    "NW",
    "NNW",
  ];
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return dirs[index];
}

/**
 * Classifies a WeatherAPI.com condition code (+ text fallback) into a visual
 * weather kind and an optional severe-weather label used by the scoring engine.
 */
export function classifyWeatherApiCondition(
  code: number | null,
  text: string,
): { kind: WeatherKind; severeLabel: string | null } {
  const t = text.toLowerCase();
  let kind: WeatherKind | null = null;
  let severeLabel: string | null = null;

  switch (code) {
    case 1000:
      kind = "clear";
      break;
    case 1003:
      kind = "partly";
      break;
    case 1006:
    case 1009:
      kind = "cloudy";
      break;
    case 1030:
    case 1135:
    case 1147:
      kind = "fog";
      break;
    case 1063:
    case 1150:
    case 1153:
      kind = "drizzle";
      break;
    case 1072:
    case 1168:
    case 1171:
      kind = "sleet";
      severeLabel = "Freezing drizzle";
      break;
    case 1066:
    case 1114:
      kind = "snow";
      break;
    case 1117:
      kind = "snow";
      severeLabel = "Blizzard";
      break;
    case 1069:
    case 1204:
    case 1207:
    case 1249:
    case 1252:
      kind = "sleet";
      break;
    case 1180:
    case 1183:
    case 1186:
    case 1189:
    case 1192:
    case 1240:
    case 1243:
      kind = "rain";
      break;
    case 1195:
      kind = "rain";
      severeLabel = "Heavy rain";
      break;
    case 1246:
      kind = "rain";
      severeLabel = "Torrential rain";
      break;
    case 1198:
    case 1201:
      kind = "sleet";
      severeLabel = "Freezing rain";
      break;
    case 1210:
    case 1213:
    case 1216:
    case 1219:
    case 1255:
    case 1258:
      kind = "snow";
      break;
    case 1222:
    case 1225:
      kind = "snow";
      severeLabel = "Heavy snow";
      break;
    case 1237:
    case 1261:
    case 1264:
      kind = "sleet";
      break;
    case 1087:
    case 1273:
    case 1276:
      kind = "thunder";
      severeLabel = "Thunderstorms";
      break;
    case 1279:
    case 1282:
      kind = "snow";
      severeLabel = "Thunderstorms with snow";
      break;
    default:
      break;
  }

  // Text-based fallback for unmapped or newly introduced codes.
  if (!kind) {
    if (/thunder|lightning/.test(t)) {
      kind = "thunder";
      severeLabel ??= "Thunderstorms";
    } else if (/blizzard/.test(t)) {
      kind = "snow";
      severeLabel ??= "Blizzard";
    } else if (/freez/.test(t)) {
      kind = /rain|drizzle/.test(t) ? "sleet" : "snow";
      severeLabel ??= /rain/.test(t) ? "Freezing rain" : "Freezing precipitation";
    } else if (/sleet|ice pellet|hail/.test(t)) {
      kind = "sleet";
    } else if (/snow/.test(t)) {
      kind = "snow";
    } else if (/torrential/.test(t)) {
      kind = "rain";
      severeLabel ??= "Torrential rain";
    } else if (/heavy rain/.test(t)) {
      kind = "rain";
      severeLabel ??= "Heavy rain";
    } else if (/rain|shower/.test(t)) {
      kind = "rain";
    } else if (/drizzle/.test(t)) {
      kind = "drizzle";
    } else if (/fog|mist|haze|smoke|dust|sand/.test(t)) {
      kind = "fog";
    } else if (/overcast/.test(t)) {
      kind = "cloudy";
    } else if (/cloud/.test(t)) {
      kind = "partly";
    } else {
      kind = "cloudy";
    }
  }

  // Some codes map to a benign kind while the text still flags thunder.
  if (kind !== "thunder" && kind !== "fog" && /thunder/.test(t)) {
    kind = "thunder";
    severeLabel ??= "Thunderstorms";
  }

  return { kind, severeLabel };
}

/** Normalizes a parsed WeatherAPI.com `current.json` response. */
export function normalizeWeatherApi(raw: unknown, query: string): NormalizedWeather {
  const r = raw as {
    location?: Record<string, unknown>;
    current?: Record<string, unknown>;
  } | null;
  const loc = r?.location;
  const cur = r?.current;
  if (!loc || !cur || typeof loc.name !== "string" || !cur.condition) {
    throw new Error("Unexpected WeatherAPI response shape");
  }

  const condition = cur.condition as Record<string, unknown>;
  const code = num(condition.code);
  const text = str(condition.text) || "Current conditions";
  const { kind, severeLabel } = classifyWeatherApiCondition(code, text);
  const windDir = str(cur.wind_dir);

  return {
    provider: "weatherapi",
    query,
    location: {
      name: str(loc.name) || query,
      region: str(loc.region),
      country: str(loc.country),
      lat: num(loc.lat),
      lon: num(loc.lon),
      timezone: str(loc.tz_id) || null,
      localTime: str(loc.localtime) || null,
    },
    current: {
      tempC: num(cur.temp_c),
      feelsLikeC: num(cur.feelslike_c),
      conditionText: text,
      conditionCode: code,
      kind,
      isDay: cur.is_day === 1 || cur.is_day === true,
      humidity: num(cur.humidity),
      windKph: num(cur.wind_kph),
      windDir: windDir || null,
      gustKph: num(cur.gust_kph),
      uv: num(cur.uv),
      precipMm: num(cur.precip_mm),
      pressureMb: num(cur.pressure_mb),
      cloudPct: num(cur.cloud),
      visibilityKm: num(cur.vis_km),
      observedAt: str(cur.last_updated) || null,
      severeLabel,
    },
    fetchedAt: new Date().toISOString(),
  };
}

export interface WmoInfo {
  text: string;
  kind: WeatherKind;
  severeLabel: string | null;
}

/** Maps an Open-Meteo / WMO weather code to text, visual kind and severity. */
export function classifyWmoCode(code: number | null): WmoInfo {
  switch (code) {
    case 0:
      return { text: "Clear sky", kind: "clear", severeLabel: null };
    case 1:
      return { text: "Mainly clear", kind: "partly", severeLabel: null };
    case 2:
      return { text: "Partly cloudy", kind: "partly", severeLabel: null };
    case 3:
      return { text: "Overcast", kind: "cloudy", severeLabel: null };
    case 45:
      return { text: "Fog", kind: "fog", severeLabel: null };
    case 48:
      return { text: "Depositing rime fog", kind: "fog", severeLabel: null };
    case 51:
      return { text: "Light drizzle", kind: "drizzle", severeLabel: null };
    case 53:
      return { text: "Moderate drizzle", kind: "drizzle", severeLabel: null };
    case 55:
      return { text: "Dense drizzle", kind: "drizzle", severeLabel: null };
    case 56:
      return { text: "Light freezing drizzle", kind: "sleet", severeLabel: "Freezing drizzle" };
    case 57:
      return { text: "Dense freezing drizzle", kind: "sleet", severeLabel: "Freezing drizzle" };
    case 61:
      return { text: "Slight rain", kind: "rain", severeLabel: null };
    case 63:
      return { text: "Moderate rain", kind: "rain", severeLabel: null };
    case 65:
      return { text: "Heavy rain", kind: "rain", severeLabel: "Heavy rain" };
    case 66:
      return { text: "Light freezing rain", kind: "sleet", severeLabel: "Freezing rain" };
    case 67:
      return { text: "Heavy freezing rain", kind: "sleet", severeLabel: "Freezing rain" };
    case 71:
      return { text: "Slight snow fall", kind: "snow", severeLabel: null };
    case 73:
      return { text: "Moderate snow fall", kind: "snow", severeLabel: null };
    case 75:
      return { text: "Heavy snow fall", kind: "snow", severeLabel: "Heavy snow" };
    case 77:
      return { text: "Snow grains", kind: "snow", severeLabel: null };
    case 80:
      return { text: "Slight rain showers", kind: "rain", severeLabel: null };
    case 81:
      return { text: "Moderate rain showers", kind: "rain", severeLabel: null };
    case 82:
      return { text: "Violent rain showers", kind: "rain", severeLabel: "Violent rain showers" };
    case 85:
      return { text: "Slight snow showers", kind: "snow", severeLabel: null };
    case 86:
      return { text: "Heavy snow showers", kind: "snow", severeLabel: "Heavy snow" };
    case 95:
      return { text: "Thunderstorm", kind: "thunder", severeLabel: "Thunderstorms" };
    case 96:
    case 99:
      return { text: "Thunderstorm with hail", kind: "thunder", severeLabel: "Thunderstorms with hail" };
    default:
      return { text: "Current conditions", kind: "cloudy", severeLabel: null };
  }
}

/** Normalizes Open-Meteo geocoding + forecast responses into the shared shape. */
export function normalizeOpenMeteo(
  place: OpenMeteoPlace,
  forecast: unknown,
  query: string,
): NormalizedWeather {
  const f = forecast as { current?: Record<string, unknown>; timezone?: unknown } | null;
  const c = f?.current;
  if (!c || typeof c !== "object") {
    throw new Error("Unexpected Open-Meteo response shape");
  }

  const code = num(c.weather_code);
  const info = classifyWmoCode(code);
  const localTime = str(c.time).replace("T", " ") || null;
  const windDegrees = num(c.wind_direction_10m);

  return {
    provider: "open-meteo",
    query,
    location: {
      name: str(place.name) || query,
      region: str(place.admin1),
      country: str(place.country),
      lat: num(place.latitude),
      lon: num(place.longitude),
      timezone: str(f?.timezone) || str(place.timezone) || null,
      localTime,
    },
    current: {
      tempC: num(c.temperature_2m),
      feelsLikeC: num(c.apparent_temperature),
      conditionText: info.text,
      conditionCode: code,
      kind: info.kind,
      isDay: c.is_day === 1 || c.is_day === true,
      humidity: num(c.relative_humidity_2m),
      windKph: num(c.wind_speed_10m),
      windDir: windDegrees == null ? null : compassDirection(windDegrees),
      gustKph: num(c.wind_gusts_10m),
      uv: num(c.uv_index),
      precipMm: num(c.precipitation),
      pressureMb: num(c.pressure_msl),
      cloudPct: num(c.cloud_cover),
      visibilityKm: null,
      observedAt: localTime,
      severeLabel: info.severeLabel,
    },
    fetchedAt: new Date().toISOString(),
  };
}
