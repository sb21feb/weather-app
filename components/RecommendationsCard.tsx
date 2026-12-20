import { cx } from "@/lib/api";
import type { Recommendation, RecommendationTone } from "@/lib/recommendations";

const TONE_CLASS: Record<RecommendationTone, string> = {
  positive: "rec-positive",
  caution: "rec-caution",
  warning: "rec-warning",
  info: "rec-info",
};

export default function RecommendationsCard({
  recommendations,
  className,
}: {
  recommendations: Recommendation[];
  className?: string;
}) {
  return (
    <article className={cx("card flex h-full flex-col p-6 sm:p-7", className)}>
      <p className="eyebrow">Before you step out</p>
      <h3 className="mt-2 font-display text-xl font-semibold tracking-tight text-white">
        What to expect
      </h3>
      <ul className="mt-4 space-y-2.5">
        {recommendations.map((item) => (
          <li key={item.id} className={cx("rec-item", TONE_CLASS[item.tone])}>
            <span className="rec-icon" aria-hidden="true">
              {item.icon}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug text-slate-100">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{item.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-auto pt-4 text-[11px] leading-relaxed text-faint">
        General comfort guidance, not safety advice. Follow local official alerts when weather turns
        severe.
      </p>
    </article>
  );
}
