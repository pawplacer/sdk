import { afterEach, describe, expect, it, vi } from "vitest";

import { PawPlacerClient, runsInBrowser } from "../src/client";
import {
  apiErrorFrom,
  PawPlacerError,
  PawPlacerInputError,
  PawPlacerResponseValidationError,
} from "../src/errors";
import { responseMeta } from "../src/response-meta";
import { API_VERSION, SDK_VERSION } from "../src/version";
import {
  MINIMAL_PET_INPUT,
  makePet,
  PET_ID,
  page,
  useStubServer,
} from "./helpers";

const stub = useStubServer();

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("construction", () => {
  it("reads PAWPLACER_API_KEY when apiKey is omitted", async () => {
    vi.stubEnv("PAWPLACER_API_KEY", "  env-key  ");
    stub.handler = () => ({ body: page([]) });

    await new PawPlacerClient({ apiUrl: stub.url }).pets.list();

    expect(stub.requests[0].headers["x-api-key"]).toBe("env-key");
  });

  it("throws when no API key is available", () => {
    vi.stubEnv("PAWPLACER_API_KEY", "");
    expect(() => new PawPlacerClient()).toThrow(
      expect.objectContaining({
        name: "PawPlacerInputError",
        code: "api_key_required",
      }),
    );
    expect(() => new PawPlacerClient({ apiKey: "   " })).toThrow(
      "PawPlacer API key is required",
    );
  });

  it("reads PAWPLACER_API_URL when apiUrl is omitted", async () => {
    vi.stubEnv("PAWPLACER_API_URL", `${stub.url}/`);
    stub.handler = () => ({ body: page([]) });

    await new PawPlacerClient({ apiKey: "test-key" }).pets.list();

    expect(stub.requests).toHaveLength(1);
  });

  it.each([
    "https://www.pawplacer.com",
    "https://staging.pawplacer.com/",
    "http://localhost:3000",
    "http://127.0.0.1:54321",
    "http://[::1]:3000",
  ])("accepts apiUrl %s", (apiUrl) => {
    expect(
      () => new PawPlacerClient({ apiKey: "test-key", apiUrl }),
    ).not.toThrow();
  });

  it.each([
    [{ apiUrl: "www.pawplacer.com" }, "invalid_api_url"],
    [{ apiUrl: "ftp://pawplacer.com" }, "invalid_api_url"],
    [{ apiUrl: "http://www.pawplacer.com" }, "invalid_api_url"],
    [{ apiUrl: "http://192.168.1.20:3000" }, "invalid_api_url"],
    [{ apiKey: "ppk_live_abc…" }, "invalid_api_key"],
    [{ apiKey: "ppk live" }, "invalid_api_key"],
    [{ timeout: 0 }, "invalid_input"],
    [{ timeout: 99_999_999_999 }, "invalid_input"],
    [{ maxRetries: -1 }, "invalid_input"],
    [{ maxRetries: 1.5 }, "invalid_input"],
    [{ fetch: "fetch" }, "invalid_input"],
    [{ debug: "yes" }, "invalid_input"],
  ])("refuses %o with a PawPlacerInputError", (config, code) => {
    expect(
      () => new PawPlacerClient({ apiKey: "test-key", ...(config as object) }),
    ).toThrow(expect.objectContaining({ name: "PawPlacerInputError", code }));
  });

  it("says http works only for loopback hosts", () => {
    expect(
      () =>
        new PawPlacerClient({ apiKey: "k", apiUrl: "http://api.example.com" }),
    ).toThrow("http works only for localhost, 127.0.0.1, and [::1]");
  });

  it.each([
    [{ retryLimit: 1 }, "retryLimit is now maxRetries."],
    [
      { retryBackoffLimit: 1 },
      "retryBackoffLimit is gone: timeout covers the whole call",
    ],
    [
      { allowBrowser: true },
      "allowBrowser is gone: the SDK runs only on a server",
    ],
    [{ dangerouslyAllowBrowser: true }, "dangerouslyAllowBrowser is gone"],
    [{ cache: false }, "cache is gone: every call reads from the API"],
    [{ apiKy: "x" }, "Unknown PawPlacerClient option: apiKy."],
  ])("refuses option %o and says what to use", (config, message) => {
    expect(
      () => new PawPlacerClient({ apiKey: "test-key", ...(config as object) }),
    ).toThrow(message);
  });

  it("sends auth, accept, user-agent, and API version headers and strips trailing slashes", async () => {
    stub.handler = () => ({ body: page([]) });

    await stub.client({ apiUrl: `${stub.url}///` }).pets.list();

    const { headers, path } = stub.requests[0];
    expect(path).toBe("/api/pets");
    expect(headers["x-api-key"]).toBe("test-key");
    expect(headers.accept).toBe("application/json");
    expect(headers["user-agent"]).toBe(`pawplacer-sdk/${SDK_VERSION}`);
    expect(headers["x-api-version"]).toBe(API_VERSION);
    expect(API_VERSION).toBe("3.3.0");
  });

  it("sends JSON bodies with a content type, and refuses a body that isn't JSON before sending", async () => {
    stub.handler = () => ({ body: makePet() });
    const client = stub.client();

    await client.pets.create(MINIMAL_PET_INPUT);
    expect(stub.requests[0].headers["content-type"]).toBe("application/json");

    await expect(
      client.pets.create({ ...MINIMAL_PET_INPUT, chip: 10n }),
    ).rejects.toBeInstanceOf(PawPlacerInputError);
    expect(stub.requests).toHaveLength(1);
  });

  it.each(["2026-01-01T00:00:00Z ✓", "2026-01-01\nT00:00:00Z"])(
    "refuses header value %j before calling fetch, without retrying",
    async (expectedUpdatedAt) => {
      const spy = vi.fn<typeof fetch>((input, init) => fetch(input, init));

      await expect(
        stub
          .client({ fetch: spy })
          .pets.update(PET_ID, { name: "Max" }, { expectedUpdatedAt }),
      ).rejects.toMatchObject({
        name: "PawPlacerInputError",
        code: "invalid_input",
        retryable: false,
        message: expect.stringContaining("X-Expected-Updated-At"),
      });
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it("explains removed call options before sending anything", async () => {
    const client = stub.client();

    await expect(
      client.pets.get(PET_ID, { forceRefresh: true } as never),
    ).rejects.toThrow("forceRefresh is gone: every call reads from the API.");
    await expect(
      client.pets.create(MINIMAL_PET_INPUT, { idempotencyKey: false } as never),
    ).rejects.toThrow("idempotencyKey: false is gone: every write sends a key");
    await expect(
      client.pets.update(PET_ID, { name: "Max" }, { retry: false } as never),
    ).rejects.toThrow("retry is gone: every write sends an idempotency key");
    await expect(client.pets.list(undefined, { timeout: 0 })).rejects.toThrow(
      "pets.list timeout must be a whole number",
    );
    await expect(
      client.pets.list(undefined, { signal: "stop" } as never),
    ).rejects.toThrow("pets.list signal must be an AbortSignal");
    expect(stub.requests).toHaveLength(0);
  });
});

describe("server-only guard", () => {
  const node = { process: { versions: { node: "22.12.0" } } };

  it.each([
    ["Node", node],
    ["Node with jsdom", { ...node, window: {}, document: {} }],
    [
      "Node with happy-dom",
      {
        ...node,
        window: {},
        document: {},
        navigator: { userAgent: "HappyDOM" },
      },
    ],
    ["Bun", { Bun: {}, process: { versions: { bun: "1.2.0" } } }],
    ["Deno", { Deno: {}, window: {} }],
    ["Vercel Edge", { EdgeRuntime: "edge-runtime", self: {} }],
    [
      "Cloudflare Workers",
      { navigator: { userAgent: "Cloudflare-Workers" }, self: {} },
    ],
    ["an unknown server runtime", {}],
  ])("allows %s", (_runtime, scope) => {
    expect(runsInBrowser(scope)).toBe(false);
  });

  it.each([
    [
      "a browser page",
      { window: {}, document: {}, navigator: { userAgent: "Mozilla/5.0" } },
    ],
    [
      "a Web Worker",
      { WorkerGlobalScope: class {}, importScripts() {}, self: {} },
    ],
    ["a service worker", { importScripts() {}, self: {} }],
  ])("refuses %s", (_runtime, scope) => {
    expect(runsInBrowser(scope)).toBe(true);
  });

  it("lets a jsdom test environment construct the client", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {});
    expect(() => new PawPlacerClient({ apiKey: "key" })).not.toThrow();
  });

  it("refuses with browser_not_allowed when the runtime is a browser", () => {
    vi.stubGlobal("process", undefined);
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {});
    let error: unknown;
    try {
      new PawPlacerClient({ apiKey: "key" });
    } catch (caught) {
      error = caught;
    }
    vi.unstubAllGlobals();
    expect(error).toMatchObject({
      name: "PawPlacerInputError",
      code: "browser_not_allowed",
    });
  });
});

describe("API version", () => {
  it("refuses a response from an API that doesn't speak 3.x", async () => {
    stub.handler = () => ({
      body: page([]),
      headers: { "x-api-version": "2.1.0", "x-request-id": "req_old" },
    });

    await expect(stub.client().pets.list()).rejects.toMatchObject({
      name: "PawPlacerResponseValidationError",
      code: "invalid_response",
      requestId: "req_old",
      message:
        "This PawPlacer API doesn't support SDK 3 yet: it answered with API version 2.1.0.",
    });
  });

  it("puts a write's idempotency key on the version error, since an old API may have saved it", async () => {
    stub.handler = () => ({
      body: makePet(),
      headers: { "x-api-version": "2.1.0" },
    });

    await expect(
      stub.client().pets.create(MINIMAL_PET_INPUT, { idempotencyKey: "job-1" }),
    ).rejects.toMatchObject({
      code: "invalid_response",
      idempotencyKey: "job-1",
    });
  });

  it("fails closed on a 2xx without an API version", async () => {
    stub.handler = () => ({
      body: page([]),
      headers: { "x-api-version": "" },
    });

    await expect(stub.client().pets.list()).rejects.toMatchObject({
      code: "invalid_response",
      message: expect.stringContaining("didn't say which API version answered"),
    });
  });

  it("refuses a newer major and says to upgrade", async () => {
    stub.handler = () => ({
      body: makePet(),
      headers: { "x-api-version": "4.0.0" },
    });

    await expect(stub.client().pets.get(PET_ID)).rejects.toThrow(
      `answered with API version 4.0.0, and pawplacer-sdk ${SDK_VERSION} speaks version 3. Upgrade pawplacer-sdk.`,
    );
  });

  it("refuses an old API's error the same way, so its v2 message can't mislead", async () => {
    stub.handler = () => ({
      status: 400,
      body: {
        error: "Unknown field: visible_to_adopters",
        code: "validation_failed",
      },
      headers: { "x-api-version": "2.1.0" },
    });

    await expect(stub.client().pets.create(MINIMAL_PET_INPUT)).rejects.toThrow(
      "doesn't support SDK 3 yet",
    );
  });

  it("passes through an error without a version, such as a gateway's", async () => {
    stub.handler = () => ({
      status: 404,
      raw: "Not Found",
      headers: { "x-api-version": "" },
    });

    await expect(stub.client().pets.get(PET_ID)).rejects.toMatchObject({
      status: 404,
      code: "http_404",
    });
  });

  it.each(["3.0.0", "3.1.0", "3.2.0", "3.3.0", "3.4.1"])(
    "accepts API %s, contracts included",
    async (version) => {
      stub.handler = (req) =>
        req.path === "/api/contracts"
          ? { body: { type: "adopter", content: "# Terms", updated_at: null } }
          : { body: makePet(), headers: { "x-api-version": version } };
      const client = stub.client();

      expect((await client.pets.get(PET_ID)).id).toBe(PET_ID);
      expect((await client.contracts.get("adopter")).content).toBe("# Terms");
      expect(stub.requests[1].headers["x-api-version"]).toBe("3.3.0");
    },
  );

  it("refuses a contract from an API older than 3", async () => {
    stub.handler = () => ({
      body: { type: "adopter", content: "# Terms", updated_at: null },
      headers: { "x-api-version": "2.1.0" },
    });

    await expect(stub.client().contracts.get("adopter")).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});

describe("errors", () => {
  const headers = (init: Record<string, string> = {}) => new Headers(init);

  it("throws PawPlacerApiError with the API's message, code, status, and request ID", async () => {
    stub.handler = () => ({
      status: 403,
      headers: { "x-request-id": "req_123" },
      body: {
        error: "Public API access is unavailable while sample data is active.",
        code: "sample_workspace_unavailable",
        request_id: "req_123",
      },
    });
    const pending = stub.client().pets.list();

    await expect(pending).rejects.toBeInstanceOf(PawPlacerError);
    await expect(pending).rejects.toMatchObject({
      name: "PawPlacerApiError",
      message: "Public API access is unavailable while sample data is active.",
      code: "sample_workspace_unavailable",
      status: 403,
      requestId: "req_123",
      retryable: false,
      details: [],
    });
  });

  it.each([
    [408, true],
    [429, true],
    [500, true],
    [502, true],
    [503, true],
    [504, true],
    [501, false],
    [400, false],
    [404, false],
    [409, false],
    [413, false],
  ])("marks HTTP %s retryable: %s", (status, retryable) => {
    expect(apiErrorFrom({ error: "x" }, status, headers()).retryable).toBe(
      retryable,
    );
  });

  it("uses http_<status> as the code when the error body has none", () => {
    expect(apiErrorFrom({ error: "busy" }, 503, headers()).code).toBe(
      "http_503",
    );
    expect(
      apiErrorFrom({ error: "x", code: "pet_not_found" }, 404, headers()).code,
    ).toBe("pet_not_found");
    expect(apiErrorFrom(undefined, 502, headers()).message).toBe(
      "The PawPlacer API answered with HTTP 502.",
    );
  });

  it("leaves requestId undefined when neither the body nor the headers have one", () => {
    expect(
      apiErrorFrom({ error: "x" }, 400, headers()).requestId,
    ).toBeUndefined();
  });

  it("exposes the refused fields, hint, and docs", async () => {
    stub.handler = () => ({
      status: 400,
      body: {
        error: "Validation failed: name - is required",
        code: "validation_failed",
        request_id: "req_1",
        details: [
          { field: "name", error: "is required" },
          {
            field: "pets[0].create.species",
            error: "must be one of: dog, cat",
          },
        ],
        hint: "Send every required field.",
        docs: "https://www.pawplacer.com/docs/integrations/api-post",
      },
    });
    const pending = stub.client().pets.create(MINIMAL_PET_INPUT);

    await expect(pending).rejects.toMatchObject({
      code: "validation_failed",
      details: [
        { field: "name", error: "is required" },
        { field: "pets[0].create.species", error: "must be one of: dog, cat" },
      ],
      hint: "Send every required field.",
      docs: "https://www.pawplacer.com/docs/integrations/api-post",
    });
    await expect(pending).rejects.not.toHaveProperty("apiError");
  });

  it("keeps only the details it can read", () => {
    const error = apiErrorFrom(
      {
        error: "Validation failed",
        details: [
          { field: "email", error: "is required" },
          "junk",
          { field: "name" },
        ],
      },
      400,
      headers(),
    );

    expect(error.details).toEqual([{ field: "email", error: "is required" }]);
  });

  it("passes a 413 through as payload_too_large, without retrying", async () => {
    stub.handler = () => ({
      status: 413,
      body: {
        error: "The request body is too large.",
        code: "payload_too_large",
      },
    });

    await expect(
      stub.client().pets.create(MINIMAL_PET_INPUT),
    ).rejects.toMatchObject({
      name: "PawPlacerApiError",
      status: 413,
      code: "payload_too_large",
      retryable: false,
    });
    expect(stub.requests).toHaveLength(1);
  });

  it("reports a connection dropped mid-response as a retryable network error", async () => {
    stub.handler = () => ({ dropMidBody: true });

    await expect(
      stub.client({ maxRetries: 0 }).pets.list(),
    ).rejects.toMatchObject({
      name: "PawPlacerConnectionError",
      code: "network_error",
      retryable: true,
    });
  });

  it("throws PawPlacerConnectionError when the API can't be reached", async () => {
    const client = new PawPlacerClient({
      apiKey: "test-key",
      apiUrl: "http://127.0.0.1:9",
      maxRetries: 0,
    });

    await expect(client.pets.list()).rejects.toMatchObject({
      name: "PawPlacerConnectionError",
      code: "network_error",
      retryable: true,
    });
  });

  it("throws PawPlacerResponseValidationError with the request ID for a 2xx body that isn't JSON", async () => {
    stub.handler = () => ({
      raw: "<html>",
      headers: { "x-request-id": "req_html" },
    });
    const pending = stub.client().pets.create(MINIMAL_PET_INPUT);

    await expect(pending).rejects.toBeInstanceOf(
      PawPlacerResponseValidationError,
    );
    await expect(pending).rejects.toMatchObject({
      code: "invalid_response",
      requestId: "req_html",
      retryable: false,
      payload: "<html>",
      idempotencyKey: stub.requests[0].headers["idempotency-key"],
    });
  });

  it("throws PawPlacerInputError for an invalid argument, without a request", async () => {
    await expect(stub.client().pets.get("  ")).rejects.toMatchObject({
      name: "PawPlacerInputError",
      code: "invalid_input",
      retryable: false,
    });
    expect(stub.requests).toHaveLength(0);
  });

  it("wraps non-JSON error responses, using the x-request-id header", async () => {
    stub.handler = () => ({
      status: 404,
      raw: "<html>",
      headers: { "x-request-id": "req_gw" },
    });

    await expect(stub.client().pets.get(PET_ID)).rejects.toMatchObject({
      name: "PawPlacerApiError",
      status: 404,
      code: "http_404",
      requestId: "req_gw",
    });
  });

  it("throws PawPlacerResponseValidationError for an unexpected 2xx body", async () => {
    stub.handler = () => ({ body: { pets: [] } });

    await expect(stub.client().pets.list()).rejects.toMatchObject({
      name: "PawPlacerResponseValidationError",
      message: "pets list response.data must be a list.",
      payload: { pets: [] },
    });
  });

  it("rejects a person type the SDK doesn't know", async () => {
    stub.handler = () => ({
      body: { type: "donor", content: "", updated_at: null },
    });

    await expect(stub.client().contracts.get("adopter")).rejects.toThrow(
      "contract response.type must be one of: adopter, foster, surrender, volunteer.",
    );
  });
});

describe("responseMeta", () => {
  it("parses request ID, API version, rate limit, and idempotency replay", async () => {
    stub.handler = () => ({
      body: makePet(),
      headers: {
        "x-request-id": "req_9",
        "x-api-version": "3.3.0",
        "x-generated-at": "2026-01-01T00:00:00Z",
        "x-ratelimit-limit": "250",
        "x-ratelimit-remaining": "249",
        "x-ratelimit-reset": "1767225600",
        "idempotency-replay": "true",
      },
    });

    const pet = await stub
      .client()
      .pets.create(MINIMAL_PET_INPUT, { idempotencyKey: "job:1" });

    expect(responseMeta(pet)).toEqual({
      requestId: "req_9",
      apiVersion: "3.3.0",
      generatedAt: "2026-01-01T00:00:00Z",
      rateLimit: { limit: 250, remaining: 249, reset: 1767225600 },
      idempotencyReplay: true,
    });
  });

  it("belongs to each result, even for concurrent requests", async () => {
    stub.handler = async (req) => {
      const id = req.path.split("/").pop() ?? "";
      if (id === PET_ID)
        await new Promise((resolve) => setTimeout(resolve, 30));
      return {
        body: makePet({ id }),
        headers: { "x-request-id": `req-${id}` },
      };
    };
    const client = stub.client();

    const [slow, fast] = await Promise.all([
      client.pets.get(PET_ID),
      client.pets.get("other"),
    ]);

    expect(responseMeta(slow)?.requestId).toBe(`req-${PET_ID}`);
    expect(responseMeta(fast)?.requestId).toBe("req-other");
  });

  it("reads an HTTP-date Retry-After into the error's retryAfterMs", async () => {
    const retryAt = new Date(Date.now() + 120_000).toUTCString();
    stub.handler = () => ({
      status: 429,
      body: { error: "Rate limited", code: "rate_limited" },
      headers: { "retry-after": retryAt },
    });

    await expect(
      stub.client({ maxRetries: 0 }).pets.list(),
    ).rejects.toMatchObject({
      retryAfterMs: expect.toSatisfy(
        (ms: number) => ms > 100_000 && ms <= 120_000,
      ),
    });
  });

  it("flags responses from a workspace with sample data active", async () => {
    stub.handler = () => ({
      body: page([makePet({ is_sample: true })]),
      headers: { "x-pawplacer-sample-data": "true" },
    });

    const result = await stub.client().pets.list();

    expect(responseMeta(result)?.sampleData).toBe(true);
    expect(result.data[0].is_sample).toBe(true);
  });

  it("omits rateLimit when the API reports remaining as -1 (unknown)", async () => {
    stub.handler = () => ({
      body: page([]),
      headers: {
        "x-ratelimit-limit": "2000",
        "x-ratelimit-remaining": "-1",
        "x-ratelimit-reset": "1767225600",
      },
    });

    expect(responseMeta(await stub.client().pets.list())).toEqual({
      apiVersion: "3.3.0",
    });
  });

  it("gives each item from listAll its page's meta", async () => {
    stub.handler = (req) => {
      const cursor = req.query.get("cursor");
      return {
        body: page([makePet({ id: `pet-${cursor ?? "first"}` })], {
          hasMore: !cursor,
          nextCursor: cursor ? null : "c2",
        }),
        headers: {
          "x-request-id": `req-${cursor ?? "first"}`,
          "x-pawplacer-sample-data": "true",
        },
      };
    };

    const metas: (string | undefined)[] = [];
    for await (const pet of stub.client().pets.listAll({ limit: 1 })) {
      metas.push(responseMeta(pet)?.requestId);
      expect(responseMeta(pet)?.sampleData).toBe(true);
    }

    expect(metas).toEqual(["req-first", "req-c2"]);
  });

  it("is undefined for values the SDK didn't return", () => {
    expect(responseMeta({})).toBeUndefined();
    expect(responseMeta(null)).toBeUndefined();
  });
});

describe("cancellation", () => {
  it("rejects with an aborted PawPlacerError and sends nothing when already aborted", async () => {
    const controller = new AbortController();
    const reason = new Error("stop");
    controller.abort(reason);

    const client = stub.client();

    await expect(
      client.pets.list(undefined, { signal: controller.signal }),
    ).rejects.toMatchObject({
      name: "PawPlacerError",
      code: "aborted",
      retryable: false,
      cause: reason,
    });
    await expect(
      client.pets.create(MINIMAL_PET_INPUT, {
        signal: controller.signal,
        idempotencyKey: "intake-9",
      }),
    ).rejects.toMatchObject({
      name: "PawPlacerError",
      code: "aborted",
      idempotencyKey: "intake-9",
    });
    expect(stub.requests).toHaveLength(0);
  });

  it("cancels an in-flight write and keeps its idempotency key on the error", async () => {
    stub.handler = async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return { body: makePet() };
    };
    const controller = new AbortController();

    const pending = stub
      .client()
      .pets.create(MINIMAL_PET_INPUT, { signal: controller.signal });
    await vi.waitFor(() => expect(stub.requests).toHaveLength(1));
    controller.abort(new Error("cancelled"));

    await expect(pending).rejects.toMatchObject({
      code: "aborted",
      idempotencyKey: stub.requests[0].headers["idempotency-key"],
    });
  });

  it("cancels the wait between retries", async () => {
    stub.handler = () => ({
      status: 503,
      body: { error: "busy" },
      headers: { "retry-after": "1" },
    });
    const controller = new AbortController();

    const pending = stub
      .client({ timeout: 10_000 })
      .pets.list(undefined, { signal: controller.signal });
    await vi.waitFor(() => expect(stub.requests).toHaveLength(1));
    controller.abort();

    await expect(pending).rejects.toMatchObject({ code: "aborted" });
    expect(stub.requests).toHaveLength(1);
  });

  it("stops listAll between pages", async () => {
    const controller = new AbortController();
    stub.handler = (req) => ({
      body: page([makePet({ id: `pet-${req.query.get("cursor") ?? "0"}` })], {
        hasMore: true,
        nextCursor: "next",
      }),
    });

    const seen: string[] = [];
    const run = async () => {
      for await (const pet of stub
        .client()
        .pets.listAll({ limit: 1 }, { signal: controller.signal })) {
        seen.push(pet.id);
        controller.abort(new Error("stop"));
      }
    };

    await expect(run()).rejects.toMatchObject({ code: "aborted" });
    expect(seen).toEqual(["pet-0"]);
    expect(stub.requests).toHaveLength(1);
  });
});

describe("debug", () => {
  it("logs each request's method and path, and each retry", async () => {
    stub.sequence(
      { status: 503, body: { error: "busy" }, headers: { "retry-after": "0" } },
      { body: makePet() },
    );
    const log = vi.fn();

    await stub.client({ debug: log }).pets.get(PET_ID);

    expect(log).toHaveBeenCalledWith("GET", `/api/pets/${PET_ID}`);
    expect(log).toHaveBeenCalledWith("Retry 1 of 2 in 0ms after http_503");
  });

  it("leaves search text out of the logs", async () => {
    stub.handler = () => ({ body: page([]) });
    const log = vi.fn();

    await stub
      .client({ debug: log })
      .people.list({ search: "Jane Smith", type: "adopter" });

    expect(log).toHaveBeenCalledWith(
      "GET",
      "/api/people?search=[redacted]&type=adopter",
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("Jane");
  });
});
