import { cx } from "@/lib/api";
import { FACTOR_TONE_STYLES } from "@/lib/score-style";
import type { ScoreResult } from "@/lib/scoring";

export default function BreakdownCard({
  score,
  className,
}: {
  score: ScoreResult;
  className?: string;
}) {
  return (
    <article className={cx("card flex h-full flex-col p-6 sm:p-7", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Why this score</p>
          <h3 className="mt-2 font-display text-xl font-semibold tracking-tight text-white">
            Comfort breakdown
          </h3>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-muted">
          Weighted · 100 pts
        </span>
      </div>

      <ul className="mt-5 space-y-4">
        {score.factors.map((factor) => {
          const tone = FACTOR_TONE_STYLES[factor.tone];
          const value = factor.score ?? 0;
          return (
            <li key={factor.key}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-semibold text-slate-100">
                    {factor.label}
                  </span>
                  <span className="shrink-0 rounded-md border border-white/[0.07] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-muted">
                    {Math.round(factor.weight * 100)}%
                  </span>
                </div>
                <div className="flex shrink-0 items-baseline gap-2">
                  <span className="text-[11px] tabular-nums text-faint">{factor.valueText}</span>
                  <span className={cx("font-display text-sm font-semibold tabular-nums", tone.text)}>
                    {factor.score ?? "—"}
                    <span className="font-sans text-[11px] font-normal text-faint">/100</span>
                  </span>
                </div>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
                <div
                  className="factor-bar h-full rounded-full"
                  style={{
                    width: `${factor.score == null ? 0 : Math.max(2, value)}%`,
                    background: `linear-gradient(90deg, ${tone.from}, ${tone.to})`,
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">{factor.reason}</p>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto pt-6">
        <p className="border-t border-white/[0.06] pt-4 text-[11px] leading-relaxed text-faint">
          Weighted average of five comfort factors; temperature comfort uses the feels-like reading
          {score.weightsCovered < 1
            ? ". Missing readings are excluded and the remaining weights re-balanced"
            : ""}
          . Comfort caps only lower the score, and the lowest cap wins.
          {score.overrides.length > 0 && (
            <span className="text-rose-200/80"> Average before cap: {score.rawScore}/100.</span>
          )}
        </p>
      </div>
    </article>
  );
}
