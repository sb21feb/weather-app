import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/lib/api";
import {
  formatClock,
  formatLocalDateTime,
  formatNumber,
  formatTemp,
  humidityHint,
  locationSubtitle,
  providerLabel,
  uvCategory,
} from "@/lib/format";
import { isWetKind, type NormalizedWeather } from "@/lib/weather";
import { ClockIcon, DropletIcon, PinIcon, RainIcon, RefreshIcon, SunIcon, WindIcon } from "./Icons";
import { WeatherIcon } from "./WeatherIcon";

function Metric({
  icon,
  label,
  value,
  unit,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  unit: string;
  hint: string;
}) {
  return (
    <div className="metric-tile">
      <div className="flex items-center gap-1.5 text-faint">
        <span className="text-gold/80">{icon}</span>
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em]">{label}</span>
      </div>
      <p className="mt-2.5 font-display text-[1.4rem] font-semibold leading-none tracking-tight text-white tabular-nums">
        {value}
        {unit && <span className="ml-1 text-xs font-medium tracking-normal text-muted">{unit}</span>}
      </p>
      <p className="mt-1.5 truncate text-[11px] text-faint">{hint}</p>
    </div>
  );
}

export default function WeatherCard({
  weather,
  onRefresh,
  className,
}: {
  weather: NormalizedWeather;
  onRefresh?: () => void;
  className?: string;
}) {
  const loc = weather.location;
  const cur = weather.current;
  const subtitle = locationSubtitle(loc);
  const localTime = formatLocalDateTime(loc.localTime);
  const observed = formatClock(cur.observedAt);
  const hasTemp = cur.tempC != null;
  const precipHint =
    cur.precipMm != null && cur.precipMm >= 0.2
      ? "Falling now"
      : isWetKind(cur.kind)
        ? "Wet conditions"
        : "Dry right now";

  return (
    <article
      className={cx("card card-glow flex h-full flex-col p-6 sm:p-7", className)}
      style={{ "--glow": "rgba(243, 201, 105, 0.13)" } as CSSProperties}
    >
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">
            <PinIcon className="h-3.5 w-3.5 text-gold/80" />
            Current weather
          </p>
          <h2 className="mt-2.5 truncate font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {loc.name}
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            {subtitle && <span>{subtitle}</span>}
            {subtitle && localTime && (
              <span aria-hidden="true" className="text-faint">
                ·
              </span>
            )}
            {localTime && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <ClockIcon className="h-3.5 w-3.5 text-faint" />
                {localTime}
              </span>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="icon-btn"
              aria-label={`Refresh weather for ${loc.name}`}
              title="Refresh live weather"
            >
              <RefreshIcon className="h-4 w-4" />
            </button>
          )}
          <WeatherIcon
            kind={cur.kind}
            isDay={cur.isDay}
            label={`${cur.conditionText} weather icon`}
            className="h-20 w-20 text-slate-100 drop-shadow-[0_10px_26px_rgba(243,201,105,0.16)] sm:h-24 sm:w-24"
          />
        </div>
      </div>

      <div className="relative mt-6 flex flex-wrap items-end gap-x-5 gap-y-2">
        <div className="flex items-start font-display leading-none tracking-tight">
          <span className="text-7xl font-semibold text-white tabular-nums sm:text-[5.25rem]">
            {formatTemp(cur.tempC)}
          </span>
          <span className="ml-1 mt-2 text-2xl font-medium text-muted sm:text-3xl">°C</span>
        </div>
        <div className="pb-1.5">
          <p className="text-base font-semibold text-gold-soft sm:text-lg">{cur.conditionText}</p>
          <p className="mt-1 text-sm text-muted">
            Feels like{" "}
            <span className="font-medium text-slate-200 tabular-nums">
              {formatTemp(cur.feelsLikeC)}
              {cur.feelsLikeC != null ? "°C" : ""}
            </span>
          </p>
        </div>
      </div>

      <div className="relative mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric
          icon={<DropletIcon className="h-3.5 w-3.5" />}
          label="Humidity"
          value={formatNumber(cur.humidity)}
          unit={cur.humidity != null ? "%" : ""}
          hint={humidityHint(cur.humidity)}
        />
        <Metric
          icon={<WindIcon className="h-3.5 w-3.5" />}
          label="Wind"
          value={formatNumber(cur.windKph)}
          unit={cur.windKph != null ? "kph" : ""}
          hint={cur.windDir ? `From ${cur.windDir}` : "Direction unavailable"}
        />
        <Metric
          icon={<SunIcon className="h-3.5 w-3.5" />}
          label="UV index"
          value={formatNumber(cur.uv)}
          unit=""
          hint={uvCategory(cur.uv)}
        />
        <Metric
          icon={<RainIcon className="h-3.5 w-3.5" />}
          label="Precipitation"
          value={formatNumber(cur.precipMm, 1)}
          unit={cur.precipMm != null ? "mm" : ""}
          hint={precipHint}
        />
      </div>

      <div className="relative mt-auto pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-4 text-[11px] text-faint">
          <span>{observed ? `Observed ${observed} local time` : "Live observation"}</span>
          <span>
            {hasTemp ? "Metric units · " : ""}Source: {providerLabel(weather.provider)}
          </span>
        </div>
      </div>
    </article>
  );
}
