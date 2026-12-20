"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { track } from "@/lib/analytics";
import { cx } from "@/lib/api";
import { CheckIcon, CopyIcon } from "./Icons";

type TabKey = "formatted" | "raw";
const TAB_ORDER: TabKey[] = ["formatted", "raw"];

export default function JsonViewer({
  formatted,
  raw,
  providerName,
  resetKey,
  className,
}: {
  formatted: string;
  raw: string;
  providerName: string;
  resetKey: string;
  className?: string;
}) {
  const [tab, setTab] = useState<TabKey>("formatted");
  const [copied, setCopied] = useState<TabKey | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    formatted: null,
    raw: null,
  });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear copy feedback whenever a new weather response arrives.
  useEffect(() => {
    setCopied(null);
    setCopyError(null);
  }, [resetKey]);

  useEffect(() => {
    track("json_viewed", { tab });
  }, [tab, resetKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const selectTab = useCallback((next: TabKey) => {
    setTab(next);
    setCopyError(null);
  }, []);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = TAB_ORDER.indexOf(tab);
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? TAB_ORDER.length - 1
          : event.key === "ArrowRight"
            ? (current + 1) % TAB_ORDER.length
            : (current - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    const next = TAB_ORDER[nextIndex];
    selectTab(next);
    tabRefs.current[next]?.focus();
  };

  const copy = useCallback(
    async (which: TabKey) => {
      const text = which === "formatted" ? formatted : raw;
      setCopyError(null);
      let ok = false;

      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch {
        ok = false;
      }

      if (!ok) {
        // Fallback for browsers/contexts where the async clipboard API is blocked.
        try {
          const area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.top = "-9999px";
          area.style.opacity = "0";
          document.body.appendChild(area);
          area.select();
          ok = document.execCommand("copy");
          document.body.removeChild(area);
        } catch {
          ok = false;
        }
      }

      if (ok) {
        setCopied(which);
        track("json_copied", { format: which });
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setCopied((current) => (current === which ? null : current));
        }, 2000);
      } else {
        setCopied(null);
        setCopyError(
          "Couldn't access the clipboard. Select the text above and copy it manually (Ctrl/Cmd + C).",
        );
      }
    },
    [formatted, raw],
  );

  const formattedLines = formatted.split("\n").length;

  return (
    <article className={cx("card overflow-hidden", className)}>
      <div className="flex flex-col gap-4 border-b border-white/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="eyebrow">Under the hood</p>
          <h3 className="mt-2 font-display text-xl font-semibold tracking-tight text-white">
            Weather data
          </h3>
        </div>
        <div
          role="tablist"
          aria-label="Weather data format"
          className="inline-flex self-start rounded-xl border border-white/10 bg-black/30 p-1 sm:self-auto"
        >
          <button
            ref={(el) => {
              tabRefs.current.formatted = el;
            }}
            type="button"
            role="tab"
            id="tab-formatted"
            aria-selected={tab === "formatted"}
            aria-controls="panel-formatted"
            tabIndex={tab === "formatted" ? 0 : -1}
            className="tab-btn"
            onClick={() => selectTab("formatted")}
            onKeyDown={onTabKeyDown}
          >
            Formatted JSON
          </button>
          <button
            ref={(el) => {
              tabRefs.current.raw = el;
            }}
            type="button"
            role="tab"
            id="tab-raw"
            aria-selected={tab === "raw"}
            aria-controls="panel-raw"
            tabIndex={tab === "raw" ? 0 : -1}
            className="tab-btn"
            onClick={() => selectTab("raw")}
            onKeyDown={onTabKeyDown}
          >
            Raw JSON
          </button>
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <div
          id="panel-formatted"
          role="tabpanel"
          aria-labelledby="tab-formatted"
          hidden={tab !== "formatted"}
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-faint">
              Normalized response — weather, SKY CRED score &amp; recommendations · {formattedLines}{" "}
              lines
            </p>
            <button
              type="button"
              className="copy-btn"
              data-copied={copied === "formatted"}
              onClick={() => void copy("formatted")}
              aria-label="Copy formatted JSON"
            >
              {copied === "formatted" ? (
                <CheckIcon className="h-3.5 w-3.5" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5" />
              )}
              {copied === "formatted" ? "Copied!" : "Copy"}
            </button>
          </div>
          <pre className="json-pre" tabIndex={0} aria-label="Formatted weather JSON">
            {formatted}
          </pre>
        </div>

        <div id="panel-raw" role="tabpanel" aria-labelledby="tab-raw" hidden={tab !== "raw"}>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-faint">
              Raw {providerName} response, exactly as received ·{" "}
              {raw.length.toLocaleString("en-US")} characters
            </p>
            <button
              type="button"
              className="copy-btn"
              data-copied={copied === "raw"}
              onClick={() => void copy("raw")}
              aria-label={`Copy raw ${providerName} JSON`}
            >
              {copied === "raw" ? (
                <CheckIcon className="h-3.5 w-3.5" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5" />
              )}
              {copied === "raw" ? "Copied!" : "Copy"}
            </button>
          </div>
          <pre className="json-pre" tabIndex={0} aria-label={`Raw ${providerName} JSON response`}>
            {raw}
          </pre>
        </div>

        {copyError && (
          <p role="alert" className="mt-3 text-xs leading-relaxed text-rose-300">
            {copyError}
          </p>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {copied
            ? `${copied === "formatted" ? "Formatted" : "Raw"} JSON copied to clipboard.`
            : ""}
        </p>
      </div>
    </article>
  );
}
