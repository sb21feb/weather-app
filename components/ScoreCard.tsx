import type { CSSProperties } from "react";
import { cx } from "@/lib/api";
import { TONE_STYLES } from "@/lib/score-style";
import type { ScoreResult } from "@/lib/scoring";

const RADIUS = 92;
const CIRC = 2 * Math.PI * RADIUS;

export default function ScoreCard({
  score,
  className,
}: {
  score: ScoreResult;
  className?: string;
}) {
  const tone = TONE_STYLES[score.tone];
  const clamped = Math.max(0, Math.min(100, score.score));
  const offset = CIRC * (1 - clamped / 100);
  const gradientId = `gauge-grad-${score.tone}`;

  return (
    <article
      className={cx("card card-glow flex h-full flex-col p-6 sm:p-7", className)}
      style={{ "--glow": tone.glow } as CSSProperties}
    >
      <div className="relative flex items-center justify-between gap-3">
        <p className="eyebrow">SKY CRED score</p>
        <span
          className={cx(
            "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide",
            tone.pill,
          )}
        >
          {score.verdict}
        </span>
      </div>

      <div className="relative mt-5 flex flex-1 flex-col items-center">
        <div
          className="relative h-56 w-56 sm:h-60 sm:w-60"
          role="img"
          aria-label={`SKY CRED score ${score.score} out of 100, rated ${score.rating}. ${score.verdict}.`}
        >
          <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90" aria-hidden="true">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={tone.from} />
                <stop offset="100%" stopColor={tone.to} />
              </linearGradient>
            </defs>
            <circle
              cx="110"
              cy="110"
              r={RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="13"
            />
            <circle
              cx="110"
              cy="110"
              r={RADIUS}
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth="13"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              className="gauge-arc"
              style={{ strokeDashoffset: offset, "--circ": CIRC } as CSSProperties}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="flex items-start font-display leading-none tracking-tight text-white">
              <span className="text-6xl font-semibold tabular-nums sm:text-[4.25rem]">
                {score.score}
              </span>
              <span className="ml-1 mt-2 text-base font-medium text-muted">/100</span>
            </div>
            <span
              className={cx(
                "mt-3 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold",
                tone.pill,
              )}
            >
              {score.rating}
            </span>
          </div>
        </div>

        <p className="mt-4 max-w-sm text-center text-sm leading-relaxed text-muted">
          {score.summary}
        </p>

        {score.overrides.length > 0 && (
          <div className="mt-4 w-full rounded-xl border border-rose-400/25 bg-rose-500/[0.08] p-3.5 text-left">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-200">
              Comfort cap applied · final score lowered
            </p>
            <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-rose-100/80">
              {score.overrides.map((override) => (
                <li key={override.key}>{override.reason}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="relative mt-5 border-t border-white/[0.06] pt-4 text-center text-[11px] leading-relaxed text-faint">
        Weather comfort indicator for outdoor plans — not a financial credit score or a safety
        guarantee.
      </p>
    </article>
  );
}
