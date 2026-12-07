import { describe, expect, it } from "vitest";

import {
  PawPlacerApiError,
  PawPlacerResponseValidationError,
  PawPlacerStaleUpdateError,
} from "../src/errors";
import { preparePetCreate } from "../src/resources/pets";
import {
  MINIMAL_PET_INPUT,
  PET_ID,
  PET_ID_2,
  UUID_PATTERN,
  makePet,
  makePetFormBody,
  page,
  useStubServer,
} from "./helpers";

const stub = useStubServer();

describe("pets.list", () => {
  it("sends filters as query params and returns a page", async () => {
    stub.handler = () => ({
      body: page("pets", [makePet()], { total: 40, hasMore: true }),
    });

    const result = await stub.client().pets.list({
      status: "available",
      species: "dog",
      search: "  max  ",
      updated_since: "2026-01-01T00:00:00.000Z",
      limit: 12,
      offset: 24,
    });

    const { path, query, headers } = stub.requests[0];
    expect(headers["x-api-version"]).toBe("2.1.0");
    expect(path).toBe("/api/pets");
    expect(Object.fromEntries(query)).toEqual({
      limit: "12",
      offset: "24",
      search: "max",
      species: "dog",
      status: "available",
      updated_since: "2026-01-01T00:00:00.000Z",
    });
    expect(result).toMatchObject({ total: 40, hasMore: true, limit: 20 });
    expect(result.data[0].name).toBe("Max");
  });

  it("omits blank filters", async () => {
    stub.handler = () => ({ body: page("pets", []) });

    await stub.client().pets.list({ search: "  ", status: undefined });

    expect([...stub.requests[0].query]).toEqual([]);
  });

  it("validates every pet in the response", async () => {
    stub.handler = () => ({
      body: page("pets", [makePet(), { ...makePet(), breed: "Lab" }]),
    });

    await expect(stub.client().pets.list()).rejects.toThrow(
      new PawPlacerResponseValidationError(
        "pets[1].breed must be string[]",
        undefined,
      ).message,
    );
  });

  it("accepts empty-string enum fields and optional extras", async () => {
    stub.handler = () => ({
      body: page("pets", [
        makePet({ species: "", size: "", health: "" }),
        { ...makePet(), hold_until: undefined, is_sample: undefined },
      ]),
    });

    const result = await stub.client().pets.list();

    expect(result.data).toHaveLength(2);
  });
});

describe("pets.listAll", () => {
  it("pages until hasMore is false", async () => {
    stub.handler = (req) => {
      const offset = Number(req.query.get("offset"));
      return {
        body: page("pets", offset === 0 ? [makePet(), makePet({ id: PET_ID_2 })] : [makePet({ id: "p3" })], {
          offset,
          limit: 2,
          total: 3,
          hasMore: offset === 0,
        }),
      };
    };

    const ids: string[] = [];
    for await (const pet of stub.client().pets.listAll({ status: "available", limit: 2 })) {
      ids.push(pet.id);
    }

    expect(ids).toEqual([PET_ID, PET_ID_2, "p3"]);
    expect(stub.requests.map((r) => r.query.get("offset"))).toEqual(["0", "2"]);
    expect(stub.requests[0].query.get("status")).toBe("available");
  });
});

describe("pets.get", () => {
  it("fetches by ID", async () => {
    stub.handler = () => ({ body: makePet({ weight: "45lbs" }) });

    const pet = await stub.client().pets.get(` ${PET_ID} `);

    expect(stub.requests[0].path).toBe(`/api/pets/${PET_ID}`);
    expect(stub.requests[0].headers["x-api-version"]).toBe("2.1.0");
    expect(pet.weight).toBe("45lbs");
    expect(pet.id).toBe(PET_ID);
  });

  it("fetches by custom_id, URL-encoding it", async () => {
    stub.handler = () => ({ body: makePet() });

    await stub.client().pets.get("DOG 2026/001");

    expect(stub.requests[0].path).toBe("/api/pets/DOG%202026%2F001");
  });

  it("refetches a pet read by custom_id after it is updated", async () => {
    stub.handler = () => ({ body: makePet(), headers: { "cache-control": "max-age=60" } });
    const pets = stub.client().pets;

    await pets.get("DOG-1");
    await pets.update(PET_ID, { description: "New bio" });
    await pets.get("DOG-1");

    expect(stub.requests.map((req) => `${req.method} ${req.path}`)).toEqual([
      "GET /api/pets/DOG-1",
      `PATCH /api/pets/${PET_ID}`,
      "GET /api/pets/DOG-1",
    ]);
  });

  it("rejects a blank ID without a request", async () => {
    const client = stub.client();
    await expect(client.pets.get("")).rejects.toThrow("Pet ID is required");
    await expect(client.pets.get("   ")).rejects.toThrow("Pet ID is required");
    expect(stub.requests).toHaveLength(0);
  });
});

describe("pets.create", () => {
  it("posts a trimmed payload with an automatic UUID idempotency key", async () => {
    stub.handler = () => ({ status: 201, body: makePet() });

    const pet = await stub.client().pets.create({
      ...MINIMAL_PET_INPUT,
      name: "  Max  ",
      breed: [" Lab ", " "],
      adoption_fee: 250,
      description: "",
      spayed: false,
      custom_field_data: { has_yard: true },
    });

    const req = stub.requests[0];
    expect(req.method).toBe("POST");
    expect(req.path).toBe("/api/pets");
    expect(req.headers["idempotency-key"]).toMatch(UUID_PATTERN);
    expect(req.headers["x-api-version"]).toBe("2.1.0");
    expect(req.body).toEqual({
      ...MINIMAL_PET_INPUT,
      show_public: false,
      name: "Max",
      breed: ["Lab"],
      adoption_fee: "250",
      spayed: false,
      custom_field_data: { has_yard: true },
    });
    expect(pet.id).toBe(PET_ID);
  });

  it("sends a caller-provided idempotency key", async () => {
    stub.handler = () => ({ status: 201, body: makePet() });

    await stub
      .client()
      .pets.create(MINIMAL_PET_INPUT, { idempotencyKey: "sync:ext-1" });

    expect(stub.requests[0].headers["idempotency-key"]).toBe("sync:ext-1");
  });

  it("sends alternative names, hold until, and tags, and clears them on update", async () => {
    stub.handler = () => ({ status: 201, body: makePet({ alternative_names: "Bud", hold_until: "2099-01-31" }) });

    const pet = await stub.client().pets.create({
      ...MINIMAL_PET_INPUT,
      status: "hold",
      alternative_names: " Bud ",
      hold_until: "2099-01-31",
      tags: [" Urgent ", ""],
    });
    await stub.client().pets.update(PET_ID, { alternative_names: "", hold_until: "", tags: [] });

    expect(stub.requests[0].body).toMatchObject({
      alternative_names: "Bud",
      hold_until: "2099-01-31",
      tags: ["Urgent"],
    });
    expect(stub.requests[1].body).toEqual({ alternative_names: "", hold_until: "", tags: [] });
    expect(pet.alternative_names).toBe("Bud");
  });

  it("leaves size and health to the workspace pet form", async () => {
    stub.handler = () => ({ status: 201, body: makePet() });

    await stub.client().pets.create(MINIMAL_PET_INPUT);
    await stub.client().pets.create({ ...MINIMAL_PET_INPUT, size: "small" });

    expect(stub.requests[0].body).not.toHaveProperty("size");
    expect(stub.requests[0].body).not.toHaveProperty("health");
    expect(stub.requests[1].body).toMatchObject({ size: "small" });
  });

  it("preparePetCreate returns the exact body create sends, without a request", async () => {
    stub.handler = () => ({ status: 201, body: makePet() });
    const input = { ...MINIMAL_PET_INPUT, name: " Max ", adoption_fee: 90 };

    const prepared = preparePetCreate(input);
    await stub.client().pets.create(input);

    expect(prepared).toEqual({ ...MINIMAL_PET_INPUT, adoption_fee: "90", show_public: false });
    expect(stub.requests[0].body).toEqual(prepared);
    expect(preparePetCreate({ ...MINIMAL_PET_INPUT, show_public: true }).show_public).toBe(true);
    expect(() => preparePetCreate({ ...MINIMAL_PET_INPUT, nickname: "M" } as never)).toThrow(
      "Unknown pet fields: nickname",
    );
  });

  it.each([
    ["name"],
    ["species"],
    ["age_category"],
    ["sex"],
    ["status"],
  ])("requires %s", async (field) => {
    const input = { ...MINIMAL_PET_INPUT, [field]: " " };
    await expect(stub.client().pets.create(input as never)).rejects.toThrow(
      `Pet is missing required fields: ${field}`,
    );
    expect(stub.requests).toHaveLength(0);
  });

  it("names every missing required field at once", () => {
    expect(() => preparePetCreate({ name: "Max" } as never)).toThrow(
      "Pet is missing required fields: species, age_category, sex, status",
    );
  });

  it.each([
    [{ breed: "Lab" }, "Pet breed must be an array of strings"],
    [{ breed: ["Lab", 1] }, "Pet breed must be an array of strings"],
    [{ description: 5 }, "Pet description must be a string"],
    [{ adoption_fee: Number.NaN }, "Pet adoption_fee must be a finite number or string"],
    [{ custom_field_data: [] }, "Pet custom_field_data must be an object"],
    [{ spayed: "yes" }, "Pet spayed must be a boolean"],
  ])("rejects malformed field %o", async (fields, message) => {
    await expect(
      stub.client().pets.create({ ...MINIMAL_PET_INPUT, ...fields } as never),
    ).rejects.toThrow(message);
  });

  it("rejects an unrecognized privacy field instead of dropping it", async () => {
    const input = { ...MINIMAL_PET_INPUT, showPublic: false };
    await expect(stub.client().pets.create(input)).rejects.toThrow("Unknown pet fields: showPublic");
    expect(stub.requests).toHaveLength(0);
  });

  it("rejects a non-object payload", async () => {
    await expect(stub.client().pets.create(null as never)).rejects.toThrow(
      "Pet create payload must be an object",
    );
  });
});

describe("pets.update", () => {
  it("patches only the given fields, URL-encoding the identifier", async () => {
    stub.handler = () => ({ body: makePet() });

    await stub.client().pets.update("DOG 2026/001", { description: " New bio " });

    const req = stub.requests[0];
    expect(req.method).toBe("PATCH");
    expect(req.path).toBe("/api/pets/DOG%202026%2F001");
    expect(req.body).toEqual({ description: "New bio" });
    expect(req.headers["idempotency-key"]).toMatch(UUID_PATTERN);
  });

  it("sends empty arrays and empty strings so fields can be cleared", async () => {
    stub.handler = () => ({ body: makePet() });

    await stub.client().pets.update(PET_ID, {
      image_urls: [],
      special_needs: [],
      description: "",
      intake_date: "  ",
      adoption_fee: "",
    });

    expect(stub.requests[0].body).toEqual({
      image_urls: [],
      special_needs: [],
      description: "",
      intake_date: "",
      adoption_fee: "",
    });
  });

  it("refuses to clear a required field and ignores null", async () => {
    stub.handler = () => ({ body: makePet() });

    await expect(
      stub.client().pets.update(PET_ID, { name: " ", sex: "" as never, weight: "5lbs" }),
    ).rejects.toThrow("Pet required fields can't be cleared: name, sex");
    expect(stub.requests).toHaveLength(0);

    await stub.client().pets.update(PET_ID, { status: null, weight: "5lbs" } as never);
    expect(stub.requests[0].body).toEqual({ weight: "5lbs" });
  });

  it("rejects an empty update", async () => {
    await expect(stub.client().pets.update(PET_ID, {})).rejects.toThrow(
      "Pet update payload must include at least one field",
    );
    await expect(
      stub.client().pets.update(PET_ID, { description: undefined }),
    ).rejects.toThrow("at least one field");
    expect(stub.requests).toHaveLength(0);
  });

  it("drops the cached detail for the returned pet", async () => {
    let description = "old";
    stub.handler = (req) => {
      if (req.method === "PATCH") description = "new";
      return {
        body: makePet({ description }),
        headers: { "cache-control": req.method === "GET" ? "max-age=60" : "no-store" },
      };
    };
    const client = stub.client();

    await client.pets.get(PET_ID);
    await client.pets.update("custom-1", { description: "new" });
    const pet = await client.pets.get(PET_ID);

    expect(pet.description).toBe("new");
    expect(stub.requests.map((r) => r.method)).toEqual(["GET", "PATCH", "GET"]);
  });

  it("sends expectedUpdatedAt as X-Expected-Updated-At alongside the idempotency key", async () => {
    stub.handler = () => ({ body: makePet() });

    await stub.client().pets.update(
      PET_ID,
      { description: "new" },
      { expectedUpdatedAt: "2026-11-28T21:28:11.123456+00:00" },
    );

    const req = stub.requests[0];
    expect(req.headers["x-expected-updated-at"]).toBe(
      "2026-11-28T21:28:11.123456+00:00",
    );
    expect(req.headers["idempotency-key"]).toMatch(UUID_PATTERN);
    expect(req.body).toEqual({ description: "new" });
  });

  it("omits X-Expected-Updated-At when no expectedUpdatedAt is given", async () => {
    stub.handler = () => ({ body: makePet() });

    await stub.client().pets.update(PET_ID, { description: "new" }, { expectedUpdatedAt: " " });

    expect(stub.requests[0].headers["x-expected-updated-at"]).toBeUndefined();
  });

  it("throws PawPlacerStaleUpdateError with the current updated_at on 412 stale_update, without retrying", async () => {
    stub.handler = () => ({
      status: 412,
      body: {
        error: "This pet changed after your integration read it.",
        code: "stale_update",
        current_updated_at: "2026-11-28T21:30:00.654321+00:00",
        request_id: "req-412",
      },
    });

    const error = await stub
      .client()
      .pets.update(PET_ID, { description: "new" }, { expectedUpdatedAt: "2026-11-28T21:28:11.123456+00:00" })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PawPlacerStaleUpdateError);
    expect(error).toBeInstanceOf(PawPlacerApiError);
    expect(error).toMatchObject({
      status: 412,
      code: "stale_update",
      requestId: "req-412",
      currentUpdatedAt: "2026-11-28T21:30:00.654321+00:00",
    });
    expect(stub.requests).toHaveLength(1);
  });

  it("re-reads the pet from the API after a stale update instead of the cache", async () => {
    stub.handler = (req) =>
      req.method === "PATCH"
        ? {
            status: 412,
            body: { error: "Stale", code: "stale_update", current_updated_at: "2026-11-28T21:30:00Z" },
          }
        : {
            body: makePet({ updated_at: "2026-11-28T21:30:00Z" }),
            headers: { "cache-control": "max-age=60" },
          };
    const client = stub.client();

    await client.pets.get(PET_ID);
    await client.pets
      .update(PET_ID, { description: "new" }, { expectedUpdatedAt: "2026-11-28T21:28:00Z" })
      .catch(() => undefined);
    await client.pets.get(PET_ID);

    expect(stub.requests.map((r) => r.method)).toEqual(["GET", "PATCH", "GET"]);
  });

  it("keeps other 412 responses as plain PawPlacerApiError", async () => {
    stub.handler = () => ({ status: 412, body: { error: "Nope", code: "other" } });

    const error = await stub.client().pets.update(PET_ID, { description: "new" }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PawPlacerApiError);
    expect(error).not.toBeInstanceOf(PawPlacerStaleUpdateError);
  });
});

describe("pets.getForm", () => {
  it("returns the workspace form with its fields, statuses, and species", async () => {
    const fields = [{ field_key: "favorite_toy", label: "Favorite toy", field_type: "text", required: false }];
    stub.handler = () => ({
      body: makePetFormBody({ custom_fields: fields }),
      headers: { "cache-control": "private, max-age=60" },
    });
    const pets = stub.client().pets;

    expect(await pets.getForm()).toEqual({
      fields,
      workspace: { name: "Demo Rescue" },
      statuses: [{ id: "status-1", name: "available", label: "Available", care_state: "in_care" }],
      supported_species: ["cat", "dog"],
    });
    await pets.getForm();
    expect(stub.requests).toHaveLength(1);
    expect(stub.requests[0].path).toBe("/api/pets/custom-fields");
  });

  it("refetches the form after invalidateCache(\"pets:form\")", async () => {
    stub.handler = () => ({
      body: makePetFormBody(),
      headers: { "cache-control": "max-age=60" },
    });
    const client = stub.client();

    await client.pets.getForm();
    client.invalidateCache("pets:form");
    await client.pets.getForm();

    expect(stub.requests).toHaveLength(2);
  });

  it("loads the assigned form for a pet UUID or custom_id on every call", async () => {
    const record = { id: PET_ID, species: "cat", updated_at: "2026-11-01T03:04:05.123456+00:00" };
    stub.handler = () => ({
      body: makePetFormBody({ record }),
      headers: { "cache-control": "max-age=60" },
    });
    const pets = stub.client().pets;

    expect(await pets.getForm("CAT 04")).toMatchObject({ record });
    await pets.getForm("CAT 04");
    expect(stub.requests.map((req) => req.query.get("pet"))).toEqual(["CAT 04", "CAT 04"]);
  });

  it("rejects a pet's form response without its record or its updated_at", async () => {
    stub.handler = () => ({ body: makePetFormBody() });
    await expect(stub.client().pets.getForm("DOG-04")).rejects.toThrow(
      "pet form response.record must be an object",
    );

    stub.handler = () => ({
      body: makePetFormBody({ record: { id: PET_ID, species: "dog", updated_at: null } }),
    });
    await expect(stub.client().pets.getForm("DOG-04")).rejects.toThrow(
      "record.updated_at must be string",
    );
  });

  it("checks that field options are a list of strings", async () => {
    const field = { field_key: "size", label: "Size", field_type: "select", required: false };
    stub.handler = () => ({
      body: makePetFormBody({ custom_fields: [{ ...field, options: ["small", "large"] }, { ...field, options: null }] }),
    });
    const { fields } = await stub.client().pets.getForm();
    expect(fields.map((item) => item.options)).toEqual([["small", "large"], null]);

    stub.handler = () => ({ body: makePetFormBody({ custom_fields: [{ ...field, options: [1] }] }) });
    await expect(stub.client().pets.getForm()).rejects.toThrow(
      "custom_fields[0].options must be string[] (optional)|null",
    );
  });

  it.each(["workspace", "statuses", "supported_species"])(
    "rejects a form response without %s",
    async (key) => {
      const body: Record<string, unknown> = makePetFormBody();
      delete body[key];
      stub.handler = () => ({ body });

      await expect(stub.client().pets.getForm()).rejects.toBeInstanceOf(
        PawPlacerResponseValidationError,
      );
    },
  );

  it("rejects a malformed field definition", async () => {
    stub.handler = () => ({
      body: makePetFormBody({ custom_fields: [{ field_key: "x", label: "X", field_type: "text" }] }),
    });

    await expect(stub.client().pets.getForm()).rejects.toThrow(
      "custom_fields[0].required must be boolean",
    );
  });
});

it("keeps authorized internal reads separate from regular cached pet reads", async () => {
  stub.handler = ({ query }) => ({
    body: makePet(query.get("include_internal") === "true"
      ? { internal_custom_field_data: { intake_pathway: "Stray" } }
      : {}),
    headers: { "cache-control": "max-age=60" },
  });
  const api = stub.client().pets;

  await api.get(PET_ID);
  expect(await api.get(PET_ID, { includeInternal: true })).toMatchObject({
    internal_custom_field_data: { intake_pathway: "Stray" },
  });
  expect(await api.get(PET_ID)).not.toHaveProperty("internal_custom_field_data");
  expect(stub.requests).toHaveLength(2);
});
