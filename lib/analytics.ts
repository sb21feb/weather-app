type AnalyticsValue = string | number | boolean | null | undefined;

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

/**
 * Lightweight, dependency-free analytics hook. Events are pushed to
 * `window.dataLayer` (ready for GTM or any tag manager) and dispatched as a
 * `skycred:analytics` CustomEvent. It never throws and collects no personal data.
 */
export function track(event: string, props: Record<string, AnalyticsValue> = {}): void {
  if (typeof window === "undefined") return;
  try {
    const detail = { event, ...props, ts: Date.now() };
    window.dataLayer = window.dataLayer ?? [];
    window.dataLayer.push(detail);
    window.dispatchEvent(new CustomEvent("skycred:analytics", { detail }));
  } catch {
    // Analytics must never break the interface.
  }
}
