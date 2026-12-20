import { cx } from "@/lib/api";
import { AlertIcon, RefreshIcon } from "./Icons";

export function LoadingPanel({ label }: { label: string }) {
  return (
    <div className="card card-glow overflow-hidden p-6 sm:p-8" role="status" aria-live="polite">
      <div className="flex flex-col items-center text-center">
        <div className="sky-spinner" aria-hidden="true" />
        <p className="mt-5 font-display text-lg font-semibold tracking-tight text-white sm:text-xl">
          Reading the sky over <span className="text-gold-soft">{label}</span>…
        </p>
        <p className="mt-1.5 text-sm text-muted">
          Fetching live conditions and scoring your comfort.
        </p>
      </div>
      <div className="mt-8 grid gap-4 lg:grid-cols-12" aria-hidden="true">
        <div className="skeleton h-56 lg:col-span-7 lg:h-72" />
        <div className="skeleton h-56 lg:col-span-5 lg:h-72" />
        <div className="skeleton hidden h-56 lg:col-span-7 lg:block" />
        <div className="skeleton hidden h-56 lg:col-span-5 lg:block" />
      </div>
    </div>
  );
}

export interface ErrorPanelProps {
  code: string;
  message: string;
  retryable: boolean;
  onRetry: () => void;
}

export function ErrorPanel({ code, message, retryable, onRetry }: ErrorPanelProps) {
  const notFound = code === "CITY_NOT_FOUND";
  const invalid = code === "INVALID_QUERY" || code === "EMPTY_QUERY";
  const title = notFound
    ? "City not found"
    : invalid
      ? "That doesn't look like a city"
      : "Couldn't read that sky";

  return (
    <div className="card card-glow overflow-hidden p-8 text-center sm:p-12" role="alert">
      <div
        className={cx(
          "mx-auto grid h-14 w-14 place-items-center rounded-2xl border",
          "border-rose-400/25 bg-rose-500/10 text-rose-200",
        )}
      >
        <AlertIcon className="h-7 w-7" />
      </div>
      <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight text-white">{title}</h2>
      <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-muted">{message}</p>
      {notFound && (
        <p className="mx-auto mt-2.5 max-w-md text-xs leading-relaxed text-faint">
          Tip: include the country for common names, like “Delhi, India”, or pick one of the popular
          cities above.
        </p>
      )}
      {retryable && (
        <div className="mt-6 flex justify-center">
          <button type="button" className="btn-outline" onClick={onRetry}>
            <RefreshIcon className="h-4 w-4" />
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
