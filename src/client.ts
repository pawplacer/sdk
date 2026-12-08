import { PawPlacerInputError } from "./errors";
import { MAX_TIMEOUT_MS, requireRecord, wholeNumber } from "./input";
import { AdoptionFeesApi } from "./resources/adoption-fees";
import { ContractsApi } from "./resources/contracts";
import { PeopleApi } from "./resources/people";
import { PetsApi } from "./resources/pets";
import { Transport } from "./transport";
import type { PawPlacerConfig } from "./types";

export const DEFAULT_API_URL = "https://www.pawplacer.com";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

type Scope = Record<string, unknown> & {
  process?: {
    versions?: { node?: unknown; bun?: unknown };
    env?: Record<string, string | undefined>;
  };
  navigator?: { userAgent?: unknown };
};

const scope: Scope = globalThis;

export function runsInBrowser(scope: Scope): boolean {
  if (
    scope.process?.versions?.node ||
    scope.process?.versions?.bun ||
    scope.Bun ||
    scope.Deno ||
    typeof scope.EdgeRuntime === "string" ||
    scope.navigator?.userAgent === "Cloudflare-Workers"
  ) {
    return false;
  }
  return (
    (scope.window !== undefined && scope.document !== undefined) ||
    typeof scope.WorkerGlobalScope === "function" ||
    typeof scope.importScripts === "function"
  );
}

function environment(name: string): string | undefined {
  return scope.process?.env?.[name]?.trim() || undefined;
}

function resolveApiKey(apiKey: unknown): string {
  if (apiKey !== undefined && typeof apiKey !== "string") {
    throw new PawPlacerInputError("apiKey must be a string.", {
      code: "invalid_api_key",
    });
  }
  const resolved = apiKey?.trim() || environment("PAWPLACER_API_KEY");
  if (!resolved) {
    throw new PawPlacerInputError(
      "PawPlacer API key is required. Pass apiKey or set PAWPLACER_API_KEY. Generate a key in Settings > SDK/API.",
      { code: "api_key_required" },
    );
  }
  if (!/^[\x21-\x7e]+$/.test(resolved)) {
    throw new PawPlacerInputError(
      "The PawPlacer API key has characters a key can't contain. Copy it again from Settings > SDK/API.",
      { code: "invalid_api_key" },
    );
  }
  return resolved;
}

function resolveApiUrl(apiUrl: unknown): string {
  if (apiUrl !== undefined && typeof apiUrl !== "string") {
    throw new PawPlacerInputError("apiUrl must be a string.", {
      code: "invalid_api_url",
    });
  }
  const resolved = (
    apiUrl?.trim() ||
    environment("PAWPLACER_API_URL") ||
    DEFAULT_API_URL
  ).replace(/\/+$/, "");
  const url = URL.canParse(resolved) ? new URL(resolved) : undefined;
  const secure =
    url?.protocol === "https:" ||
    (url?.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname));
  if (!url || !secure) {
    throw new PawPlacerInputError(
      `apiUrl must be a full https URL, like ${DEFAULT_API_URL}. http works only for localhost, 127.0.0.1, and [::1].`,
      { code: "invalid_api_url" },
    );
  }
  return resolved;
}

const CONFIG_OPTIONS = {
  apiKey: true,
  apiUrl: true,
  timeout: true,
  maxRetries: true,
  fetch: true,
  debug: true,
} as const satisfies Record<keyof PawPlacerConfig, true>;

const REPLACED_OPTIONS: Record<string, string> = {
  retryLimit: "retryLimit is now maxRetries.",
  retryBackoffLimit:
    "retryBackoffLimit is gone: timeout covers the whole call, retries included, and the SDK picks the backoff.",
  allowBrowser:
    "allowBrowser is gone: the SDK runs only on a server, so your API key stays secret.",
  dangerouslyAllowBrowser:
    "dangerouslyAllowBrowser is gone: the SDK runs only on a server, so your API key stays secret.",
  cache:
    "cache is gone: every call reads from the API. Cache results in your own app if you need to.",
};

function refuseUnknownOptions(options: object): void {
  for (const key of Object.keys(options)) {
    if (Object.hasOwn(CONFIG_OPTIONS, key)) continue;
    throw new PawPlacerInputError(
      REPLACED_OPTIONS[key] ?? `Unknown PawPlacerClient option: ${key}.`,
    );
  }
}

function debugLogger(debug: unknown) {
  if (typeof debug === "function") return debug as (...args: unknown[]) => void;
  if (debug !== undefined && typeof debug !== "boolean") {
    throw new PawPlacerInputError("debug must be true, false, or a function.");
  }
  return debug
    ? (...args: unknown[]) => console.debug("[PawPlacer SDK]", ...args)
    : undefined;
}

function resolveFetch(custom: unknown): typeof fetch {
  if (custom === undefined) {
    if (typeof globalThis.fetch !== "function") {
      throw new PawPlacerInputError(
        "This runtime has no global fetch. Pass one as the fetch option.",
      );
    }
    return (input, init) => globalThis.fetch(input, init);
  }
  if (typeof custom !== "function") {
    throw new PawPlacerInputError("fetch must be a function.");
  }
  return custom as typeof fetch;
}

/**
 * The PawPlacer API client. Create one per process on your server; it reads
 * `PAWPLACER_API_KEY` and `PAWPLACER_API_URL` when you don't pass them, and
 * refuses to run in a browser or a Web Worker so your key stays secret.
 */
export class PawPlacerClient {
  readonly pets: PetsApi;
  readonly people: PeopleApi;
  readonly adoptionFees: AdoptionFeesApi;
  readonly contracts: ContractsApi;

  constructor(config: PawPlacerConfig = {}) {
    requireRecord(config, "PawPlacerClient options");
    refuseUnknownOptions(config);
    if (runsInBrowser(scope)) {
      throw new PawPlacerInputError(
        "The PawPlacer SDK runs only on a server, so your API key stays secret. Call it from your backend and send the results to the browser.",
        { code: "browser_not_allowed" },
      );
    }
    wholeNumber(config.timeout, "timeout", 1, MAX_TIMEOUT_MS);
    wholeNumber(config.maxRetries, "maxRetries", 0, 10);

    const transport = new Transport({
      apiUrl: resolveApiUrl(config.apiUrl),
      apiKey: resolveApiKey(config.apiKey),
      fetch: resolveFetch(config.fetch),
      timeout: config.timeout ?? 30_000,
      maxRetries: config.maxRetries ?? 2,
      log: debugLogger(config.debug),
    });
    this.pets = new PetsApi(transport);
    this.people = new PeopleApi(transport);
    this.adoptionFees = new AdoptionFeesApi(transport);
    this.contracts = new ContractsApi(transport);
  }
}
