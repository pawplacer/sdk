import { describe, expect, it, vi } from "vitest";

import { PawPlacerClient } from "../src/client";
import {
  MINIMAL_PET_INPUT,
  makePet,
  PET_ID,
  page,
  useStubServer,
} from "./helpers";

const stub = useStubServer();

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("timeouts", () => {
  it("lets one slow attempt use the whole timeout when it is short", async () => {
    stub.handler = async () => {
      await wait(600);
      return { body: makePet() };
    };

    const pet = await stub
      .client({ timeout: 1500 })
      .pets.create(MINIMAL_PET_INPUT);

    expect(pet.id).toBe(PET_ID);
    expect(stub.requests).toHaveLength(1);
  });

  it("gives up within the timeout when every attempt hangs", async () => {
    stub.handler = async () => {
      await wait(3000);
      return { body: makePet() };
    };
    const started = Date.now();

    await expect(
      stub.client({ timeout: 300, maxRetries: 0 }).pets.get(PET_ID),
    ).rejects.toMatchObject({
      name: "PawPlacerConnectionError",
      code: "timeout",
      retryable: true,
    });
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it("times out a body that stalls after the headers", async () => {
    stub.handler = () => ({ stallMidBody: true });
    const started = Date.now();

    await expect(
      stub.client({ timeout: 400, maxRetries: 0 }).pets.list(),
    ).rejects.toMatchObject({
      code: "timeout",
    });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("retries a hung first attempt and returns the second", async () => {
    let call = 0;
    stub.handler = async () => {
      call += 1;
      if (call === 1) await wait(6000);
      return { body: makePet() };
    };
    const started = Date.now();

    const pet = await stub
      .client({ timeout: 4500, maxRetries: 1 })
      .pets.get(PET_ID);

    expect(pet.id).toBe(PET_ID);
    expect(stub.requests).toHaveLength(2);
    expect(Date.now() - started).toBeLessThan(4500);
  });

  it("takes a timeout per call", async () => {
    stub.handler = async () => {
      await wait(1000);
      return { body: makePet() };
    };
    const client = stub.client({ timeout: 30_000, maxRetries: 0 });

    await expect(
      client.pets.get(PET_ID, { timeout: 200 }),
    ).rejects.toMatchObject({ code: "timeout" });
  });
});

describe("retries", () => {
  it("retries GETs on 5xx", async () => {
    stub.sequence(
      { status: 503, body: { error: "busy" } },
      { body: makePet() },
    );

    const pet = await stub.client().pets.get(PET_ID);

    expect(pet.id).toBe(PET_ID);
    expect(stub.requests).toHaveLength(2);
  });

  it.each([408, 429, 500, 502, 504])("retries HTTP %s", async (status) => {
    stub.sequence(
      { status, body: { error: "again" }, headers: { "retry-after": "0" } },
      { body: page([]) },
    );

    await stub.client().pets.list();

    expect(stub.requests).toHaveLength(2);
  });

  it.each([400, 404, 409, 501])("doesn't retry HTTP %s", async (status) => {
    stub.handler = () => ({ status, body: { error: "no" } });

    await expect(stub.client().pets.list()).rejects.toMatchObject({ status });
    expect(stub.requests).toHaveLength(1);
  });

  it("retries a write with the same idempotency key, and puts the key on the error", async () => {
    stub.handler = () => ({
      status: 503,
      body: { error: "busy" },
      headers: { "retry-after": "0" },
    });

    const pending = stub
      .client({ maxRetries: 1 })
      .pets.create(MINIMAL_PET_INPUT);

    await expect(pending).rejects.toMatchObject({ status: 503 });
    expect(stub.requests).toHaveLength(2);
    const firstKey = stub.requests[0].headers["idempotency-key"];
    expect(stub.requests[1].headers["idempotency-key"]).toBe(firstKey);
    await expect(pending).rejects.toMatchObject({ idempotencyKey: firstKey });
  });

  it.each([
    ["Ünïcode key ✓", "%C3%9Cn%C3%AFcode%20key%20%E2%9C%93"],
    ["line\nbreak", "line%0Abreak"],
    ["\uD83D half an emoji", "%EF%BF%BD%20half%20an%20emoji"],
    ["form: 42", "form: 42"],
  ])(
    "sends key %j as %s on every retry and every rerun with the same key",
    async (key, header) => {
      stub.handler = () => ({
        status: 503,
        body: { error: "busy" },
        headers: { "retry-after": "0" },
      });
      const client = stub.client({ maxRetries: 1 });

      await expect(
        client.pets.create(MINIMAL_PET_INPUT, { idempotencyKey: key }),
      ).rejects.toMatchObject({ status: 503, idempotencyKey: key });
      stub.handler = () => ({ body: makePet() });
      await client.pets.create(MINIMAL_PET_INPUT, { idempotencyKey: key });

      expect(
        stub.requests.map((request) => request.headers["idempotency-key"]),
      ).toEqual([header, header, header]);
    },
  );

  it("retries after a network error", async () => {
    let call = 0;
    const flaky: typeof fetch = async (input, init) => {
      call += 1;
      if (call === 1) throw new TypeError("fetch failed");
      return fetch(input, init);
    };
    stub.handler = () => ({ body: makePet() });

    const pet = await stub.client({ fetch: flaky }).pets.get(PET_ID);

    expect(pet.id).toBe(PET_ID);
    expect(call).toBe(2);
  });

  it("surfaces the last API error, not a timeout, when 5xx answers use up the budget", async () => {
    stub.handler = async () => {
      await wait(150);
      return {
        status: 503,
        body: { error: "Down for maintenance", code: "internal_error" },
      };
    };

    await expect(
      stub.client({ timeout: 700, maxRetries: 10 }).pets.list(),
    ).rejects.toMatchObject({
      name: "PawPlacerApiError",
      status: 503,
      code: "internal_error",
      message: "Down for maintenance",
    });
  });

  it("fails fast when Retry-After is beyond the time left", async () => {
    stub.handler = () => ({
      status: 429,
      body: { code: "rate_limited", error: "Wait" },
      headers: { "retry-after": "60" },
    });
    const started = Date.now();

    await expect(
      stub.client({ timeout: 5000 }).pets.getForm(),
    ).rejects.toMatchObject({
      status: 429,
      code: "rate_limited",
      retryAfterMs: 60_000,
    });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(stub.requests).toHaveLength(1);
  });

  it("fails fast on a 429 whose rate-limit reset is beyond the timeout", async () => {
    stub.handler = () => ({
      status: 429,
      body: { error: "Slow down", code: "rate_limited" },
      headers: {
        "x-ratelimit-limit": "2000",
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": String(Math.ceil(Date.now() / 1000) + 600),
      },
    });

    await expect(
      stub.client({ timeout: 5000 }).pets.list(),
    ).rejects.toMatchObject({
      code: "rate_limited",
      status: 429,
      retryAfterMs: expect.toSatisfy((ms: number) => ms > 500_000),
    });
    expect(stub.requests).toHaveLength(1);
  });

  it("waits for a Retry-After that fits in the budget", async () => {
    stub.sequence(
      { status: 503, body: { error: "busy" }, headers: { "retry-after": "1" } },
      { body: page([]) },
    );
    const started = Date.now();

    await stub.client({ timeout: 5000 }).pets.list();

    expect(Date.now() - started).toBeGreaterThanOrEqual(950);
    expect(stub.requests).toHaveLength(2);
  });
});

describe("fetch option", () => {
  it("sends every request through a custom fetch", async () => {
    const custom = vi.fn<typeof fetch>((input, init) => fetch(input, init));
    stub.handler = () => ({ body: page([]) });

    await stub.client({ fetch: custom }).pets.list({ status: "available" });

    expect(custom).toHaveBeenCalledOnce();
    const [url, init] = custom.mock.calls[0];
    expect(url).toBe(`${stub.url}/api/pets?status=available`);
    expect(init?.method).toBe("GET");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("uses the global fetch at call time by default", async () => {
    const global = vi.fn<typeof fetch>(async () =>
      Response.json(page([]), {
        headers: { "x-api-version": "3.0.0" },
      }),
    );
    vi.stubGlobal("fetch", global);
    const client = new PawPlacerClient({
      apiKey: "key",
      apiUrl: "https://api.example.test",
    });

    await client.pets.list();
    vi.unstubAllGlobals();

    expect(global).toHaveBeenCalledWith(
      "https://api.example.test/api/pets",
      expect.any(Object),
    );
  });

  it("turns a custom fetch that throws into a network error", async () => {
    const broken: typeof fetch = () => {
      throw new Error("proxy refused");
    };

    await expect(
      stub.client({ fetch: broken, maxRetries: 0 }).pets.list(),
    ).rejects.toMatchObject({
      name: "PawPlacerConnectionError",
      code: "network_error",
    });
  });
});
