import type { FactorTone, ScoreTone } from "./scoring";

export interface ToneStyle {
  from: string;
  to: string;
  text: string;
  pill: string;
  glow: string;
}

export const TONE_STYLES: Record<ScoreTone, ToneStyle> = {
  excellent: {
    from: "#34d399",
    to: "#f3c969",
    text: "text-emerald-200",
    pill: "border-emerald-300/30 bg-emerald-400/10 text-emerald-200",
    glow: "rgba(52,211,153,0.18)",
  },
  good: {
    from: "#a3e635",
    to: "#34d399",
    text: "text-lime-200",
    pill: "border-lime-300/30 bg-lime-400/10 text-lime-200",
    glow: "rgba(163,230,53,0.16)",
  },
  moderate: {
    from: "#fbbf24",
    to: "#f3c969",
    text: "text-amber-200",
    pill: "border-amber-300/30 bg-amber-400/10 text-amber-200",
    glow: "rgba(251,191,36,0.16)",
  },
  poor: {
    from: "#fb923c",
    to: "#fb7185",
    text: "text-orange-200",
    pill: "border-orange-300/30 bg-orange-400/10 text-orange-200",
    glow: "rgba(251,146,60,0.16)",
  },
  verypoor: {
    from: "#f43f5e",
    to: "#b91c1c",
    text: "text-rose-300",
    pill: "border-rose-400/30 bg-rose-500/10 text-rose-200",
    glow: "rgba(244,63,94,0.18)",
  },
};

export const FACTOR_TONE_STYLES: Record<FactorTone, { from: string; to: string; text: string }> = {
  good: { from: "#34d399", to: "#f3c969", text: "text-emerald-200" },
  fair: { from: "#fbbf24", to: "#fde68a", text: "text-amber-200" },
  poor: { from: "#fb923c", to: "#fb7185", text: "text-rose-300" },
  na: { from: "#4b5563", to: "#6b7280", text: "text-slate-400" },
};
