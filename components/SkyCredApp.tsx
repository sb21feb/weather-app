"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { track } from "@/lib/analytics";
import type { RecentSearch, WeatherApiResponse, WeatherPayload } from "@/lib/api";
import { DEFAULT_CITY, POPULAR_CITIES, findActiveCity, type City } from "@/lib/cities";
import { cityLabel, providerLabel } from "@/lib/format";
import BreakdownCard from "./BreakdownCard";
import { SearchIcon } from "./Icons";
import JsonViewer from "./JsonViewer";
import RecommendationsCard from "./RecommendationsCard";
import ScoreCard from "./ScoreCard";
import { ErrorPanel, LoadingPanel } from "./StatusPanels";
import WeatherCard from "./WeatherCard";
import WeatherEffects from "./WeatherEffects";
import { LogoMark } from "./WeatherIcon";

const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const CLIENT_TIMEOUT_MS = 14000;
const RECENTS_KEY = "skycred:recent-searches:v1";
const MAX_RECENTS = 5;
const MAX_QUERY_LENGTH = 80;

interface ErrorInfo {
  code: string;
  message: string;
  retryable: boolean;
}

type ViewState =
  | { status: "loading"; query: string; label: string; key: string }
  | { status: "success"; data: WeatherPayload }
  | { status: "error"; query: string; label: string; error: ErrorInfo };

type SearchSource = "search" | "popular" | "recent" | "initial" | "retry" | "refresh";

function cleanQuery(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function isRecentSearch(value: unknown): value is RecentSearch {
  if (!value || typeof value !== "object") return false;
  const r = value as Partial<RecentSearch>;
  return typeof r.query === "string" && typeof r.label === "string" && typeof r.country === "string";
}

export default function SkyCredApp() {
  const [view, setView] = useState<ViewState>({
    status: "loading",
    query: DEFAULT_CITY.query,
    label: DEFAULT_CITY.label,
    key: DEFAULT_CITY.query.toLowerCase(),
  });
  const [inputValue, setInputValue] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [recents, setRecents] = useState<RecentSearch[]>([]);

  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const loadingKeyRef = useRef<string | null>(DEFAULT_CITY.query.toLowerCase());
  const cacheRef = useRef<Map<string, { at: number; data: WeatherPayload }>>(new Map());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recentsReadyRef = useRef(false);

  // ---- Recent searches (local-only, optional P2 enhancement) ----
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(RECENTS_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setRecents(parsed.filter(isRecentSearch).slice(0, MAX_RECENTS));
        }
      }
    } catch {
      // localStorage can be unavailable (private mode, blocked storage) — ignore.
    }
    recentsReadyRef.current = true;
  }, []);

  useEffect(() => {
    if (!recentsReadyRef.current) return;
    try {
      window.localStorage.setItem(RECENTS_KEY, JSON.stringify(recents));
    } catch {
      // Ignore storage write failures.
    }
  }, [recents]);

  const rememberSearch = useCallback((data: WeatherPayload, searchedQuery: string) => {
    const loc = data.weather.location;
    const query = searchedQuery.trim();
    // Popular cities already have a permanent chip — keep Recent for other places.
    if (findActiveCity({ name: loc.name, country: loc.country, query })) return;
    const label =
      loc.country && loc.country.toLowerCase() !== loc.name.toLowerCase()
        ? `${loc.name}, ${loc.country}`
        : loc.name;
    const entry: RecentSearch = { query, label, country: loc.country };
    setRecents((previous) =>
      [entry, ...previous.filter((item) => item.query.toLowerCase() !== query.toLowerCase())].slice(
        0,
        MAX_RECENTS,
      ),
    );
  }, []);

  const search = useCallback(
    async (rawQuery: string, source: SearchSource = "search", options: { fresh?: boolean } = {}) => {
      const query = cleanQuery(rawQuery);
      if (!query) return;
      const key = query.toLowerCase();
      const label = cityLabel(query);
      const fresh = options.fresh === true;

      // Prevent duplicate in-flight submissions of the exact same query.
      if (!fresh && loadingKeyRef.current === key) return;

      // Serve fresh-enough client-cached results without another API call.
      const cached = cacheRef.current.get(key);
      if (!fresh && cached && Date.now() - cached.at < CLIENT_CACHE_TTL_MS) {
        abortRef.current?.abort();
        requestSeq.current += 1;
        loadingKeyRef.current = null;
        setInputError(null);
        setView({ status: "success", data: cached.data });
        return;
      }

      // Any previous in-flight request is superseded so stale data can never win.
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++requestSeq.current;
      loadingKeyRef.current = key;

      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, CLIENT_TIMEOUT_MS);

      setInputError(null);
      setView({ status: "loading", query, label, key });
      if (source === "search" || source === "retry") track("city_search_started", { query, source });
      if (source === "popular") track("popular_city_selected", { city: label });

      try {
        const res = await fetch(
          `/api/weather?q=${encodeURIComponent(query)}${fresh ? "&fresh=1" : ""}`,
          {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controller.signal,
            cache: "no-store",
          },
        );

        let payload: WeatherApiResponse | null = null;
        try {
          payload = (await res.json()) as WeatherApiResponse;
        } catch {
          payload = null;
        }

        if (seq !== requestSeq.current) return;

        if (!res.ok || !payload || payload.ok !== true) {
          const apiError = payload && payload.ok === false ? payload.error : null;
          const error: ErrorInfo = {
            code: apiError?.code ?? (res.status === 429 ? "RATE_LIMITED" : "UPSTREAM_UNAVAILABLE"),
            message:
              apiError?.message ??
              "Weather data is temporarily unavailable. Please try again shortly.",
            retryable: apiError?.retryable ?? true,
          };
          setView({ status: "error", query, label, error });
          track("city_search_failed", { query, code: error.code });
          return;
        }

        const data = payload;
        cacheRef.current.set(key, { at: Date.now(), data });
        if (loadingKeyRef.current === key) loadingKeyRef.current = null;
        setView({ status: "success", data });
        rememberSearch(data, query);
        track("city_search_success", { query, city: data.weather.location.name, source });
        track("weather_dashboard_viewed", { city: data.weather.location.name });
        track("sky_cred_score_generated", {
          city: data.weather.location.name,
          score: data.score.score,
          rating: data.score.rating,
        });
        track("weather_recommendation_viewed", {
          city: data.weather.location.name,
          count: data.recommendations.length,
        });
      } catch (err) {
        if (seq !== requestSeq.current) return;
        if ((err as { name?: string } | null)?.name === "AbortError" && !timedOut) return;
        const error: ErrorInfo = timedOut
          ? {
              code: "UPSTREAM_TIMEOUT",
              message: "The weather service took too long to respond. Please try again.",
              retryable: true,
            }
          : {
              code: "NETWORK_ERROR",
              message:
                "We couldn't reach the weather service. Check your connection and try again.",
              retryable: true,
            };
        setView({ status: "error", query, label, error });
        track("city_search_failed", { query, code: error.code });
      } finally {
        clearTimeout(timeoutId);
        if (loadingKeyRef.current === key && seq === requestSeq.current) {
          loadingKeyRef.current = null;
        }
      }
    },
    [rememberSearch],
  );

  // Initial load: default popular city.
  useEffect(() => {
    track("page_view");
    void search(DEFAULT_CITY.query, "initial");
    return () => {
      requestSeq.current += 1;
      loadingKeyRef.current = null;
      abortRef.current?.abort();
    };
  }, [search]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = cleanQuery(inputValue);
    if (!query) {
      setInputError("Enter a city name to check its sky.");
      inputRef.current?.focus();
      return;
    }
    if (query.length > MAX_QUERY_LENGTH) {
      setInputError("That looks a little long for a city name. Try a shorter search.");
      inputRef.current?.focus();
      return;
    }
    setInputError(null);
    void search(query, "search");
  };

  const handleCityChip = (city: City) => {
    setInputValue(city.query);
    setInputError(null);
    void search(city.query, "popular");
  };

  const handleRecentChip = (recent: RecentSearch) => {
    setInputValue(recent.query);
    setInputError(null);
    void search(recent.query, "recent");
  };

  const handleRetry = () => {
    if (view.status === "error") void search(view.query, "retry", { fresh: true });
  };

  const handleRefresh = () => {
    if (view.status === "success") void search(view.data.query, "refresh", { fresh: true });
  };

  const activeCity = useMemo(() => {
    if (view.status === "success") {
      return findActiveCity({
        name: view.data.weather.location.name,
        country: view.data.weather.location.country,
        query: view.data.weather.query,
      });
    }
    if (view.status === "loading") {
      return POPULAR_CITIES.find((city) => city.query.toLowerCase() === view.key) ?? null;
    }
    return null;
  }, [view]);

  const formattedJson = useMemo(() => {
    if (view.status !== "success") return "";
    const { data } = view;
    return JSON.stringify(
      {
        query: data.query,
        provider: data.weather.provider,
        weather: data.weather,
        skyCred: data.score,
        recommendations: data.recommendations,
      },
      null,
      2,
    );
  }, [view]);

  const isLoading = view.status === "loading";
  const footerProvider =
    view.status === "success" ? providerLabel(view.data.weather.provider) : "WeatherAPI.com";

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      {view.status === "success" && (
        <WeatherEffects
          kind={view.data.weather.current.kind}
          tempC={view.data.weather.current.tempC}
          feelsLikeC={view.data.weather.current.feelsLikeC}
          isDay={view.data.weather.current.isDay}
        />
      )}
      {/* ------------------------------------------------------------ Header */}
      <header className="flex items-center justify-between gap-3">
        <a href="/" className="group flex items-center gap-3 rounded-xl" aria-label="SKY CRED home">
          <LogoMark className="h-10 w-10 shadow-[0_10px_30px_-10px_rgba(243,201,105,0.65)] transition-transform duration-200 group-hover:-translate-y-0.5" />
          <span className="font-display text-xl font-bold tracking-tight text-white">
            SKY <span className="text-gold">CRED</span>
          </span>
        </a>
        <div className="flex items-center gap-2">
          <span className="badge hidden md:inline-flex">Comfort index · Not a credit score</span>
          <span className="badge">
            <span className="live-dot" aria-hidden="true" />
            LIVE WEATHER
          </span>
        </div>
      </header>

      {/* -------------------------------------------------------------- Hero */}
      <section className="mx-auto mt-12 max-w-3xl text-center sm:mt-16">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
          Check the sky before you step out
        </p>
        <h1 className="mt-5 font-display text-[2.15rem] font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
          What&rsquo;s your sky&rsquo;s <span className="text-gradient">credit score?</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-base">
          Search any city for a live weather comfort score, the numbers behind it, and what to know
          before you head out.
        </p>
      </section>

      {/* ------------------------------------------------------------ Search */}
      <section className="mx-auto mt-8 max-w-2xl" aria-label="City search">
        <form
          onSubmit={handleSubmit}
          role="search"
          noValidate
          className={`search-shell${inputError ? " invalid" : ""}`}
        >
          <SearchIcon className="h-[18px] w-[18px] shrink-0 text-faint" />
          <label htmlFor="city-search" className="sr-only">
            City name
          </label>
          <input
            ref={inputRef}
            id="city-search"
            name="city"
            type="text"
            value={inputValue}
            onChange={(event) => {
              setInputValue(event.target.value);
              if (inputError) setInputError(null);
            }}
            className="search-input"
            placeholder="Enter a city name..."
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={MAX_QUERY_LENGTH}
            aria-invalid={inputError ? true : undefined}
            aria-describedby={inputError ? "city-search-error" : "city-search-hint"}
          />
          <button type="submit" className="btn-gold" aria-label="Search weather for city">
            {isLoading ? (
              <span
                className="spin h-4 w-4 rounded-full border-2 border-[#1a1206]/25 border-t-[#1a1206]"
                aria-hidden="true"
              />
            ) : (
              <SearchIcon className="h-4 w-4" />
            )}
            <span>{isLoading ? "Checking…" : "Search"}</span>
          </button>
        </form>

        {inputError ? (
          <p id="city-search-error" role="alert" className="mt-2.5 px-1 text-[13px] text-rose-300">
            {inputError}
          </p>
        ) : (
          <p id="city-search-hint" className="mt-2.5 px-1 text-center text-xs text-faint">
            Tip: add a country for ambiguous names — “Delhi, India” or “Paris, France”.
          </p>
        )}

        <div className="mt-6 flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Popular cities">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
              Popular
            </span>
            {POPULAR_CITIES.map((city) => {
              const active = activeCity?.id === city.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  className="chip"
                  aria-pressed={active}
                  onClick={() => handleCityChip(city)}
                >
                  {active && <span className="chip-dot" aria-hidden="true" />}
                  {city.label}
                </button>
              );
            })}
          </div>

          {recents.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Recent searches">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
                Recent
              </span>
              {recents.map((recent) => (
                <button
                  key={recent.query}
                  type="button"
                  className="chip"
                  onClick={() => handleRecentChip(recent)}
                  title={`Search ${recent.label} again`}
                >
                  {recent.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setRecents([])}
                className="ml-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-faint underline decoration-white/20 underline-offset-2 transition-colors hover:text-slate-200"
                aria-label="Clear recent searches"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </section>

      {/* --------------------------------------------------------- Dashboard */}
      <section className="mt-10" aria-label="Weather dashboard">
        {view.status === "success" && (
          <p className="sr-only" role="status" aria-live="polite">
            Weather for {view.data.weather.location.name} loaded. SKY CRED score{" "}
            {view.data.score.score} out of 100, {view.data.score.rating}.
          </p>
        )}

        {view.status === "loading" && <LoadingPanel label={view.label} />}

        {view.status === "error" && (
          <ErrorPanel
            code={view.error.code}
            message={view.error.message}
            retryable={view.error.retryable}
            onRetry={handleRetry}
          />
        )}

        {view.status === "success" && (
          <div
            key={`${view.data.fetchedAt}-${view.data.weather.location.name}`}
            className="rise-in grid gap-4 lg:grid-cols-12"
          >
            <WeatherCard
              weather={view.data.weather}
              onRefresh={handleRefresh}
              className="lg:col-span-7"
            />
            <ScoreCard score={view.data.score} className="lg:col-span-5" />
            <BreakdownCard score={view.data.score} className="lg:col-span-7" />
            <RecommendationsCard
              recommendations={view.data.recommendations}
              className="lg:col-span-5"
            />
            <JsonViewer
              formatted={formattedJson}
              raw={view.data.raw}
              providerName={providerLabel(view.data.weather.provider)}
              resetKey={view.data.fetchedAt}
              className="lg:col-span-12"
            />
          </div>
        )}
      </section>

      {/* ------------------------------------------------------------- Footer */}
      <footer className="mt-14 border-t border-white/[0.06] pt-6 text-center">
        <p className="text-xs text-muted">
          Powered by {footerProvider} · Not a real credit score, just vibes.
        </p>
        <p className="mx-auto mt-2 max-w-2xl text-[11px] leading-relaxed text-faint">
          SKY CRED is a weather comfort indicator for everyday planning — not a financial product
          and not a substitute for official weather warnings or safety advice. Data may be delayed;
          check local official sources before severe weather.
        </p>
      </footer>
    </div>
  );
}
