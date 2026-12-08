import { parseRetryAfterMs } from "./internal";
import type { ApiResponseMeta, RateLimitInfo } from "./types";

const metas = new WeakMap<object, ApiResponseMeta>();

/**
 * The headers of the response a value the SDK returned came from:
 * `requestId`, `apiVersion`, `generatedAt`, `rateLimit`, `idempotencyReplay`,
 * `sampleData`, and `publicOnly`. An item yielded by `listAll` reports its
 * page's. `undefined` for values the SDK didn't return.
 */
export function responseMeta(value: unknown): ApiResponseMeta | undefined {
  return typeof value === "object" && value !== null
    ? metas.get(value)
    : undefined;
}

export function attachMeta<T>(value: T, meta: ApiResponseMeta | undefined): T {
  if (meta && typeof value === "object" && value !== null) {
    metas.set(value, meta);
  }
  return value;
}

function parseInteger(value: string | null): number | undefined {
  if (value === null) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseRateLimit(headers: Headers): RateLimitInfo | undefined {
  const limit = parseInteger(headers.get("x-ratelimit-limit"));
  const remaining = parseInteger(headers.get("x-ratelimit-remaining"));
  const reset = parseInteger(headers.get("x-ratelimit-reset"));
  if (
    limit === undefined ||
    remaining === undefined ||
    remaining < 0 ||
    reset === undefined
  ) {
    return undefined;
  }
  const retryAfterMs = parseRetryAfterMs(headers);
  return {
    limit,
    remaining,
    reset,
    ...(retryAfterMs !== undefined && { retryAfterMs }),
  };
}

export function parseResponseMeta(headers: Headers): ApiResponseMeta {
  const flag = (name: string) =>
    headers.get(name)?.toLowerCase() === "true" || undefined;
  const meta: ApiResponseMeta = {
    requestId: headers.get("x-request-id") || undefined,
    apiVersion: headers.get("x-api-version") || undefined,
    generatedAt: headers.get("x-generated-at") || undefined,
    rateLimit: parseRateLimit(headers),
    idempotencyReplay: flag("idempotency-replay"),
    sampleData: flag("x-pawplacer-sample-data"),
    publicOnly: flag("x-pawplacer-public-only"),
  };
  for (const key of Object.keys(meta) as (keyof ApiResponseMeta)[]) {
    if (meta[key] === undefined) delete meta[key];
  }
  return meta;
}
