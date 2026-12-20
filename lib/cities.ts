export interface City {
  id: string;
  /** Label shown on the chip. */
  label: string;
  /** Query sent to the weather provider (qualified to avoid ambiguity). */
  query: string;
  /** Country text used to match the resolved location back to this chip. */
  countryHint: string;
}

export const POPULAR_CITIES: City[] = [
  { id: "delhi", label: "Delhi", query: "Delhi, India", countryHint: "India" },
  { id: "mumbai", label: "Mumbai", query: "Mumbai, India", countryHint: "India" },
  { id: "bengaluru", label: "Bengaluru", query: "Bengaluru, India", countryHint: "India" },
  { id: "london", label: "London", query: "London, United Kingdom", countryHint: "United Kingdom" },
  { id: "new-york", label: "New York", query: "New York, United States", countryHint: "United States" },
  { id: "tokyo", label: "Tokyo", query: "Tokyo, Japan", countryHint: "Japan" },
  { id: "singapore", label: "Singapore", query: "Singapore", countryHint: "Singapore" },
  { id: "sydney", label: "Sydney", query: "Sydney, Australia", countryHint: "Australia" },
];

export const DEFAULT_CITY = POPULAR_CITIES[0];

/** Finds the popular city that matches a resolved weather location, if any. */
export function findActiveCity(
  resolved: { name: string; country: string; query: string } | null,
): City | null {
  if (!resolved) return null;
  const name = resolved.name.toLowerCase();
  const country = resolved.country.toLowerCase();
  const query = resolved.query.toLowerCase();
  return (
    POPULAR_CITIES.find((city) => city.query.toLowerCase() === query) ??
    POPULAR_CITIES.find(
      (city) => city.label.toLowerCase() === name && country.includes(city.countryHint.toLowerCase()),
    ) ??
    null
  );
}
