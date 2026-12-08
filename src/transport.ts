import {
  apiErrorFrom,
  PawPlacerApiError,
  PawPlacerConnectionError,
  PawPlacerError,
  PawPlacerInputError,
  PawPlacerResponseValidationError,
} from "./errors";
import { attachMeta, parseResponseMeta } from "./response-meta";
import type { WriteOptions } from "./types";
import { API_VERSION, SDK_VERSION } from "./version";

const MIN_ATTEMPT_MS = 2_000;
const MAX_BACKOFF_MS = 3_000;
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;

export interface TransportConfig {
  apiUrl: string;
  apiKey: string;
  fetch: typeof fetch;
  timeout: number;
  maxRetries: number;
  log?: (...args: unknown[]) => void;
}

interface Call<T> {
  method: "GET" | "POST" | "PATCH";
  path: string;
  query?: URLSearchParams;
  body?: unknown;
  headers?: Record<string, string>;
  parse: (payload: unknown) => T;
  options?: WriteOptions;
}

interface Exchange<T> {
  url: string;
  init: RequestInit;
  parse: (payload: unknown) => T;
  signal?: AbortSignal;
  idempotencyKey?: string;
}

function aborted(
  signal: AbortSignal,
  idempotencyKey: string | undefined,
): PawPlacerError {
  return new PawPlacerError("The PawPlacer API call was cancelled.", {
    code: "aborted",
    idempotencyKey,
    cause: signal.reason,
  });
}

function sleep(
  ms: number,
  { signal, idempotencyKey }: Exchange<unknown>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }
    function cancel(this: AbortSignal) {
      clearTimeout(timer);
      reject(aborted(this, idempotencyKey));
    }
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

function backoff(attempt: number): number {
  const ceiling = Math.min(MAX_BACKOFF_MS, 300 * 2 ** attempt);
  return Math.round(ceiling / 2 + Math.random() * (ceiling / 2));
}

function checkApiVersion(
  headers: Headers,
  required: boolean,
  idempotencyKey: string | undefined,
): void {
  const version = headers.get("x-api-version")?.trim();
  if (!version && !required) return;
  const major = Number.parseInt(version ?? "", 10);
  if (major === 3) return;
  const refuse = (message: string) =>
    new PawPlacerResponseValidationError(message, {
      requestId: headers.get("x-request-id") || undefined,
      idempotencyKey,
    });
  if (!version) {
    throw refuse(
      "The PawPlacer API didn't say which API version answered, so the SDK didn't use the response. SDK 3 needs API version 3.",
    );
  }
  if (major > 3) {
    throw refuse(
      `The PawPlacer API answered with API version ${version}, and pawplacer-sdk ${SDK_VERSION} speaks version 3. Upgrade pawplacer-sdk.`,
    );
  }
  throw refuse(
    `This PawPlacer API doesn't support SDK 3 yet: it answered with API version ${version}.`,
  );
}

function describeQuery(query: URLSearchParams | undefined): string {
  if (!query?.size) return "";
  const parts = [...query].map(([key, value]) =>
    key === "search"
      ? `${key}=[redacted]`
      : `${key}=${encodeURIComponent(value)}`,
  );
  return `?${parts.join("&")}`;
}

export class Transport {
  constructor(private config: TransportConfig) {}

  async request<T>(call: Call<T>): Promise<T> {
    const { signal, timeout } = call.options ?? {};
    const idempotencyKey =
      call.method === "GET"
        ? undefined
        : call.options?.idempotencyKey?.trim() ||
          globalThis.crypto.randomUUID();
    if (signal?.aborted) throw aborted(signal, idempotencyKey);
    const exchange: Exchange<T> = {
      url: `${this.config.apiUrl}${call.path}${call.query?.size ? `?${call.query}` : ""}`,
      init: this.requestInit(call, idempotencyKey),
      parse: call.parse,
      signal,
      idempotencyKey,
    };
    const deadline = Date.now() + (timeout ?? this.config.timeout);
    const { maxRetries, log } = this.config;
    let lastApiError: PawPlacerApiError | undefined;

    for (let attempt = 0; ; attempt++) {
      const remaining = deadline - Date.now();
      const attemptMs = Math.min(
        remaining,
        Math.max(MIN_ATTEMPT_MS, remaining / (maxRetries - attempt + 1)),
      );
      log?.(call.method, `${call.path}${describeQuery(call.query)}`);
      let failure: PawPlacerError;
      try {
        return await this.attempt(exchange, attemptMs);
      } catch (error) {
        if (!(error instanceof PawPlacerError) || !error.retryable) throw error;
        failure = error;
      }
      let wait = backoff(attempt);
      if (failure instanceof PawPlacerApiError) {
        lastApiError = failure;
        wait = failure.retryAfterMs ?? wait;
      }
      const surfaced =
        failure.code === "timeout" && lastApiError ? lastApiError : failure;
      if (attempt >= maxRetries || Date.now() + wait >= deadline) {
        throw surfaced;
      }
      log?.(
        `Retry ${attempt + 1} of ${maxRetries} in ${wait}ms after ${failure.code}`,
      );
      await sleep(wait, exchange);
    }
  }

  private requestInit(
    call: Call<unknown>,
    idempotencyKey: string | undefined,
  ): RequestInit {
    const headers: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": `pawplacer-sdk/${SDK_VERSION}`,
      "X-Api-Version": API_VERSION,
      "X-API-Key": this.config.apiKey,
      ...call.headers,
    };
    if (idempotencyKey) {
      headers["Idempotency-Key"] = PRINTABLE_ASCII.test(idempotencyKey)
        ? idempotencyKey
        : encodeURIComponent(idempotencyKey.toWellFormed());
    }
    for (const [name, value] of Object.entries(headers)) {
      try {
        new Headers({ [name]: value });
      } catch (error) {
        throw new PawPlacerInputError(
          `The ${name} header can't be sent: it has a line break or a character HTTP headers can't carry.`,
          { cause: error },
        );
      }
    }
    if (call.body === undefined) return { method: call.method, headers };
    let body: string;
    try {
      body = JSON.stringify(call.body);
    } catch (error) {
      throw new PawPlacerInputError("The request body can't be sent as JSON.", {
        cause: error,
      });
    }
    headers["Content-Type"] = "application/json";
    return { method: call.method, headers, body };
  }

  private async attempt<T>(exchange: Exchange<T>, ms: number): Promise<T> {
    const { signal, idempotencyKey } = exchange;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const connectionError = (cause: unknown, message: string) => {
      if (signal?.aborted) return aborted(signal, idempotencyKey);
      if (controller.signal.aborted) {
        return new PawPlacerConnectionError(
          "The PawPlacer API didn't answer in time.",
          { code: "timeout", idempotencyKey, cause },
        );
      }
      return new PawPlacerConnectionError(message, {
        code: "network_error",
        idempotencyKey,
        cause,
      });
    };
    try {
      let response: Response;
      try {
        response = await this.config.fetch(exchange.url, {
          ...exchange.init,
          signal: controller.signal,
        });
      } catch (error) {
        throw connectionError(error, "Couldn't reach the PawPlacer API.");
      }
      let text: string;
      try {
        text = await response.text();
      } catch (error) {
        throw connectionError(
          error,
          "The connection to the PawPlacer API closed before the response finished.",
        );
      }
      return read(response, text, exchange);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
}

function read<T>(
  response: Response,
  text: string,
  { parse, idempotencyKey }: Exchange<T>,
): T {
  const { headers, status } = response;
  checkApiVersion(headers, response.ok, idempotencyKey);
  if (!response.ok) {
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {}
    throw apiErrorFrom(body, status, headers, idempotencyKey);
  }
  const meta = parseResponseMeta(headers);
  const { requestId } = meta;
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch (error) {
    throw new PawPlacerResponseValidationError(
      "The PawPlacer API's response wasn't valid JSON.",
      { payload: text, requestId, idempotencyKey, cause: error },
    );
  }
  try {
    return attachMeta(parse(payload), meta);
  } catch (error) {
    if (!(error instanceof PawPlacerResponseValidationError)) throw error;
    throw new PawPlacerResponseValidationError(error.message, {
      payload: error.payload,
      requestId,
      idempotencyKey,
    });
  }
}
