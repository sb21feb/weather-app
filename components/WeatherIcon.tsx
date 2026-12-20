import type { WeatherKind } from "@/lib/weather";

const SUN_COLOR = "#f3c969";
const MOON_COLOR = "#ddd6fe";
const RAIN_COLOR = "#7dd3fc";
const SNOW_COLOR = "#bae6fd";
const CLOUD_FILL = "#12131c";

/** 24-unit sun glyph (rays + disc), scaled/positioned by the caller. */
function SunGlyph({ strokeWidth = 1.5 }: { strokeWidth?: number }) {
  return (
    <g>
      <circle cx="12" cy="12" r="4.6" fill={SUN_COLOR} />
      <g stroke={SUN_COLOR} strokeWidth={strokeWidth} strokeLinecap="round">
        <path d="M12 1.9v2.3M12 19.8v2.3M1.9 12h2.3M19.8 12h2.3" />
        <path d="m4.9 4.9 1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6" />
      </g>
    </g>
  );
}

/** 24-unit cloud glyph (Feather-style path), scaled/positioned by the caller. */
function CloudGlyph({
  transform,
  opacity = 1,
  strokeWidth = 1.05,
}: {
  transform: string;
  opacity?: number;
  strokeWidth?: number;
}) {
  return (
    <g transform={transform} opacity={opacity}>
      <path
        d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"
        fill={CLOUD_FILL}
        fillOpacity={0.92}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function Flake({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const r = 6 * scale;
  return (
    <g
      transform={`translate(${x} ${y})`}
      stroke={SNOW_COLOR}
      strokeWidth={3.2 * scale}
      strokeLinecap="round"
    >
      <path d={`M0 ${-r}V${r}`} />
      <path d={`M${-r * 0.87} ${-r * 0.5}L${r * 0.87} ${r * 0.5}`} />
      <path d={`M${-r * 0.87} ${r * 0.5}L${r * 0.87} ${-r * 0.5}`} />
    </g>
  );
}

function Drop({ x, y, len = 12 }: { x: number; y: number; len?: number }) {
  return (
    <path
      d={`M${x} ${y}l${-len * 0.32} ${len}`}
      stroke={RAIN_COLOR}
      strokeWidth={4.2}
      strokeLinecap="round"
    />
  );
}

function MoonBig() {
  return (
    <g>
      <path d="M64 20a29 29 0 1 0 22 46A24 24 0 0 1 64 20Z" fill={MOON_COLOR} />
      <circle cx="26" cy="26" r="2.2" fill={SUN_COLOR} />
      <circle cx="20" cy="56" r="1.5" fill={SUN_COLOR} opacity={0.85} />
      <circle cx="78" cy="84" r="1.8" fill={MOON_COLOR} opacity={0.8} />
    </g>
  );
}

export function WeatherIcon({
  kind,
  isDay,
  className,
  label,
}: {
  kind: WeatherKind;
  isDay: boolean;
  className?: string;
  label?: string;
}) {
  const ariaLabel = label ?? `Weather icon: ${kind}${kind === "clear" || kind === "partly" ? (isDay ? " (day)" : " (night)") : ""}`;
  const sunny = kind === "clear" || kind === "partly";

  return (
    <svg
      viewBox="0 0 96 96"
      className={className}
      role="img"
      aria-label={ariaLabel}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "clear" &&
        (isDay ? (
          <g transform="translate(12 12) scale(3)">
            <SunGlyph strokeWidth={1.25} />
          </g>
        ) : (
          <MoonBig />
        ))}

      {kind === "partly" && (
        <>
          {isDay ? (
            <g transform="translate(53 12) scale(1.9)">
              <SunGlyph strokeWidth={1.4} />
            </g>
          ) : (
            <path d="M80 16a16 16 0 1 0 9 28A13.2 13.2 0 0 1 80 16Z" fill={MOON_COLOR} />
          )}
          <CloudGlyph transform="translate(2 20) scale(3)" />
        </>
      )}

      {kind === "cloudy" && (
        <>
          <CloudGlyph transform="translate(24 4) scale(2.4)" opacity={0.55} strokeWidth={1.2} />
          <CloudGlyph transform="translate(2 22) scale(3)" />
        </>
      )}

      {kind === "fog" && (
        <>
          <CloudGlyph transform="translate(10 0) scale(2.9)" />
          <g stroke="currentColor" strokeWidth={4} opacity={0.7}>
            <path d="M18 74h58" />
            <path d="M26 83h44" />
          </g>
        </>
      )}

      {kind === "drizzle" && (
        <>
          <CloudGlyph transform="translate(6 0) scale(3.2)" />
          <g stroke={RAIN_COLOR} strokeWidth={4} strokeLinecap="round">
            <path d="M36 78v4" />
            <path d="M49 78v4" />
            <path d="M62 78v4" />
          </g>
        </>
      )}

      {kind === "rain" && (
        <>
          <CloudGlyph transform="translate(6 0) scale(3.2)" />
          <Drop x={38} y={73} />
          <Drop x={52} y={73} />
          <Drop x={66} y={73} />
        </>
      )}

      {kind === "sleet" && (
        <>
          <CloudGlyph transform="translate(6 -2) scale(2.9)" />
          <Drop x={34} y={70} len={10} />
          <Flake x={52} y={79} scale={0.9} />
          <Drop x={70} y={70} len={10} />
        </>
      )}

      {kind === "snow" && (
        <>
          <CloudGlyph transform="translate(6 0) scale(3)" />
          <Flake x={30} y={80} scale={0.85} />
          <Flake x={50} y={84} scale={0.95} />
          <Flake x={69} y={78} scale={0.8} />
        </>
      )}

      {kind === "thunder" && (
        <>
          <CloudGlyph transform="translate(6 -4) scale(3)" />
          <path
            d="M54 52 36 80h12l-6 16 24-28H54l8-16Z"
            fill={SUN_COLOR}
            stroke={SUN_COLOR}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="skycred-logo-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe4a8" />
          <stop offset="0.5" stopColor="#f3c969" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#skycred-logo-grad)" />
      <path
        d="M28.4 21.2a7.4 7.4 0 0 0-14-2.2 5.6 5.6 0 0 0 .9 11h11.6a4.5 4.5 0 0 0 1.5-8.8Z"
        fill="#0b0b10"
        fillOpacity={0.86}
      />
      <path
        d="m16.2 24.2 2.8 2.8 5.3-5.6"
        fill="none"
        stroke="#f3c969"
        strokeWidth={2.3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
