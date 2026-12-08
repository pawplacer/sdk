export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function queryValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value.trim() : String(value);
}

export function buildSearchParams(params?: object): URLSearchParams {
  const search = new URLSearchParams();
  if (!params) return search;
  const entries = Object.entries(params)
    .map(([key, value]): [string, unknown] => [
      key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
      value,
    ])
    .sort(([a], [b]) => a.localeCompare(b));
  for (const [key, value] of entries) {
    for (const item of Array.isArray(value) ? value : [value]) {
      const text = queryValue(item);
      if (text) search.append(key, text);
    }
  }
  return search;
}

export function parseRetryAfterMs(headers: Headers): number | undefined {
  const value = headers.get("retry-after")?.trim();
  if (value) {
    const seconds = Number(value);
    const delay = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(value) - Date.now();
    return Number.isFinite(delay) ? Math.max(0, delay) : undefined;
  }
  const reset = Number(headers.get("x-ratelimit-reset"));
  return headers.get("x-ratelimit-remaining")?.trim() === "0" && reset > 0
    ? Math.max(0, reset * 1000 - Date.now())
    : undefined;
}
