import { isRecord, parseRetryAfterMs } from "./internal";
import type { ApiErrorDetail, PawPlacerErrorCode } from "./types";

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readDetails(value: unknown): ApiErrorDetail[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item)) return [];
    const error = nonEmptyString(item.error);
    return error ? [{ field: nonEmptyString(item.field) ?? "", error }] : [];
  });
}

/**
 * Base class of every error the SDK throws.
 *
 * `code` is a stable snake_case identifier, `retryable` says whether the same
 * call can succeed when tried again, and `requestId` identifies the request
 * for PawPlacer support when the API answered.
 */
export class PawPlacerError extends Error {
  readonly code: PawPlacerErrorCode;
  readonly retryable: boolean;
  readonly requestId?: string;
  /**
   * For a failed or cancelled write: its idempotency key, as you passed it or
   * as the SDK made it. The API may have saved the write, so retry with this
   * key and it can't be saved twice.
   */
  readonly idempotencyKey?: string;

  constructor(
    message: string,
    options: {
      code: PawPlacerErrorCode;
      retryable?: boolean;
      requestId?: string;
      idempotencyKey?: string;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options.cause });
    this.name = "PawPlacerError";
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.requestId = options.requestId;
    this.idempotencyKey = options.idempotencyKey;
  }
}

interface ApiErrorOptions {
  status: number;
  code: PawPlacerErrorCode;
  requestId?: string;
  idempotencyKey?: string;
  details?: ApiErrorDetail[];
  hint?: string;
  docs?: string;
  retryAfterMs?: number;
}

/**
 * Thrown for every non-2xx response from the PawPlacer API.
 *
 * `code` comes from the error body when the API returns one, otherwise it is
 * `http_<status>` (for example a gateway 502). `retryable` is true for 408,
 * 429, 500, 502, 503, and 504.
 */
export class PawPlacerApiError extends PawPlacerError {
  readonly status: number;
  /** Each field the API refused, with why. Empty when the error isn't about fields. */
  readonly details: ApiErrorDetail[];
  /** What to change, when the API suggests something. */
  readonly hint?: string;
  /** A link to the docs for this error. */
  readonly docs?: string;
  /** Milliseconds the API asked you to wait before trying again. */
  readonly retryAfterMs?: number;

  constructor(message: string, options: ApiErrorOptions) {
    super(message, {
      code: options.code,
      retryable: RETRYABLE_STATUSES.has(options.status),
      requestId: options.requestId,
      idempotencyKey: options.idempotencyKey,
    });
    this.name = "PawPlacerApiError";
    this.status = options.status;
    this.details = options.details ?? [];
    this.hint = options.hint;
    this.docs = options.docs;
    this.retryAfterMs = options.retryAfterMs;
  }
}

/** Thrown when an update sent with `expectedUpdatedAt` finds the pet changed since. Nothing was saved. */
export class PawPlacerStaleUpdateError extends PawPlacerApiError {
  /** The pet's `updated_at` now. Read the pet again before retrying. */
  readonly currentUpdatedAt: string | null;

  constructor(
    message: string,
    options: ApiErrorOptions & { currentUpdatedAt: string | null },
  ) {
    super(message, options);
    this.name = "PawPlacerStaleUpdateError";
    this.currentUpdatedAt = options.currentUpdatedAt;
  }
}

export function apiErrorFrom(
  body: unknown,
  status: number,
  headers: Headers,
  idempotencyKey?: string,
): PawPlacerApiError {
  const payload = isRecord(body) ? body : {};
  const message =
    nonEmptyString(payload.error) ??
    nonEmptyString(payload.message) ??
    `The PawPlacer API answered with HTTP ${status}.`;
  const options: ApiErrorOptions = {
    status,
    code: nonEmptyString(payload.code) ?? `http_${status}`,
    requestId:
      nonEmptyString(payload.request_id) ??
      nonEmptyString(headers.get("x-request-id")),
    idempotencyKey,
    details: readDetails(payload.details),
    hint: nonEmptyString(payload.hint),
    docs: nonEmptyString(payload.docs),
    retryAfterMs: parseRetryAfterMs(headers),
  };
  if (options.code === "pet_adoption_flow_required" && options.hint) {
    return new PawPlacerApiError(`${message} ${options.hint}`, options);
  }
  if (status === 412 && options.code === "stale_update") {
    return new PawPlacerStaleUpdateError(message, {
      ...options,
      currentUpdatedAt: nonEmptyString(payload.current_updated_at) ?? null,
    });
  }
  return new PawPlacerApiError(message, options);
}

/**
 * Thrown when a 2xx response body isn't valid JSON or doesn't match the shape
 * the SDK expects, or when the API isn't version 3. For a write, the API may
 * already have saved the change.
 */
export class PawPlacerResponseValidationError extends PawPlacerError {
  /** The response body: parsed when it was JSON, otherwise the text. */
  readonly payload: unknown;

  constructor(
    message: string,
    {
      payload,
      ...options
    }: {
      payload?: unknown;
      requestId?: string;
      idempotencyKey?: string;
      cause?: unknown;
    } = {},
  ) {
    super(message, { ...options, code: "invalid_response" });
    this.name = "PawPlacerResponseValidationError";
    this.payload = payload;
  }
}

/**
 * Thrown when the API couldn't be reached or didn't answer in time
 * (`code` is `network_error` or `timeout`). Always retryable; for a write,
 * the API may already have saved the change.
 */
export class PawPlacerConnectionError extends PawPlacerError {
  constructor(
    message: string,
    options: {
      code: "network_error" | "timeout";
      idempotencyKey?: string;
      cause?: unknown;
    },
  ) {
    super(message, { ...options, retryable: true });
    this.name = "PawPlacerConnectionError";
  }
}

/** Thrown before any request is sent, when an argument, payload, or client option is invalid. */
export class PawPlacerInputError extends PawPlacerError {
  constructor(
    message: string,
    options: { code?: PawPlacerErrorCode; cause?: unknown } = {},
  ) {
    super(message, { ...options, code: options.code ?? "invalid_input" });
    this.name = "PawPlacerInputError";
  }
}
