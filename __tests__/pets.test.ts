import { describe, expect, it } from "vitest";
import { PawPlacerApiError } from "../src/errors";
import { UUID_PATTERN } from "../src/input";
import { placementContactErrors } from "../src/placement";
import type { PetInput } from "../src/types";
import {
  MINIMAL_PET_INPUT,
  makeField,
  makePet,
  makePetFormBody,
  PET_ID,
  PET_ID_2,
  page,
  useStubServer,
} from "./helpers";

const stub = useStubServer();

const PUBLIC_ONLY = { "x-pawplacer-public-only": "true" };

describe("listing answers", () => {
  it("returns saved answers and sends only the requested edits", async () => {
    const answers = {
      good_with_children: null,
      good_with_cats: false,
      good_with_dogs: true,
      housetrained: null,
      shots_current: true,
      declawed: false,
    } as const;
    stub.handler = () => ({ body: makePet({ species: "cat", ...answers }) });
    const pets = stub.client().pets;
    const input: PetInput = {
      ...MINIMAL_PET_INPUT,
      species: "cat",
      ...answers,
      temperaments: ["confident", "foodMotivated", "resilient"],
    };
    expect(await pets.create(input)).toMatchObject(answers);
    expect(stub.requests[0].body).toEqual(input);
    const changes = {
      shots_current: null,
      good_with_dogs: "unknown",
      good_with_cats: "yes",
      housetrained: "no",
    } as const;
    await pets.update(PET_ID, changes);
    expect(stub.requests[1].body).toEqual(changes);
  });

  it("rejects malformed answers on a list", async () => {
    stub.handler = () => ({
      body: page([{ ...makePet(), shots_current: "maybe" }]),
    });
    await expect(stub.client().pets.list()).rejects.toThrow(/shots_current/);
  });
});

describe("pets.list", () => {
  it("sends filters as query params, repeating several statuses and species", async () => {
    stub.handler = () => ({
      body: page([makePet()], { total: 40, hasMore: true }),
    });

    const result = await stub.client().pets.list({
      status: ["available", "medical_treatment"],
      species: ["dog", "cat"],
      search: "  max  ",
      updatedSince: "2026-01-01T00:00:00.000Z",
      limit: 12,
      offset: 24,
    });

    const { path, query } = stub.requests[0];
    expect(path).toBe("/api/pets");
    expect([...query]).toEqual([
      ["limit", "12"],
      ["offset", "24"],
      ["search", "max"],
      ["species", "dog"],
      ["species", "cat"],
      ["status", "available"],
      ["status", "medical_treatment"],
      ["updated_since", "2026-01-01T00:00:00.000Z"],
    ]);
    expect(result).toMatchObject({
      total: 40,
      hasMore: true,
      limit: 20,
      offset: 0,
      nextCursor: null,
    });
    expect(result.data[0].name).toBe("Max");
  });

  it("takes one status or species as a plain string", async () => {
    stub.handler = () => ({ body: page([]) });

    await stub.client().pets.list({ status: "available", species: "dog" });

    expect(stub.requests[0].query.getAll("status")).toEqual(["available"]);
    expect(stub.requests[0].query.getAll("species")).toEqual(["dog"]);
  });

  it("sends publicOnly as public_only", async () => {
    stub.handler = () => ({
      body: page([makePet()]),
      headers: PUBLIC_ONLY,
    });

    const result = await stub.client().pets.list({ publicOnly: true });

    expect(stub.requests[0].query.get("public_only")).toBe("true");
    expect(result.data).toHaveLength(1);
  });

  it("refuses a publicOnly answer from a server that didn't apply it", async () => {
    stub.handler = () => ({
      body: page([makePet({ visible_to_adopters: false })]),
    });

    await expect(
      stub.client().pets.list({ publicOnly: true }),
    ).rejects.toMatchObject({
      code: "invalid_response",
      message: expect.stringContaining("didn't apply publicOnly"),
    });
    await expect(
      stub.client().pets.get(PET_ID, { publicOnly: true }),
    ).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("takes a cursor from the page before", async () => {
    stub.handler = () => ({ body: page([], { nextCursor: null }) });

    await stub.client().pets.list({ cursor: "opaque-2", limit: 50 });

    expect([...stub.requests[0].query]).toEqual([
      ["cursor", "opaque-2"],
      ["limit", "50"],
    ]);
  });

  it("refuses unknown and malformed params and options before sending", async () => {
    const client = stub.client();

    await expect(client.pets.list({ cursor: "c", offset: 20 })).rejects.toThrow(
      "pets.list takes cursor or offset, not both",
    );
    await expect(
      client.pets.list({ updatedSince: new Date("nope") }),
    ).rejects.toMatchObject({
      name: "PawPlacerInputError",
      message:
        "pets.list updatedSince must be a valid Date or an ISO-8601 string.",
    });

    await expect(client.pets.list({ speceis: "dog" } as never)).rejects.toThrow(
      "Unknown pets.list param: speceis",
    );
    await expect(
      client.pets.get(PET_ID, { public_only: true } as never),
    ).rejects.toThrow("Unknown pets.get option: public_only");
    await expect(client.pets.list({ limit: 0 })).rejects.toThrow(
      "pets.list limit must be a whole number from 1 to 100",
    );
    await expect(client.pets.list({ status: [1] } as never)).rejects.toThrow(
      "pets.list status must be a string or a list of strings.",
    );
    expect(stub.requests).toHaveLength(0);
  });

  it("takes a Date for updatedSince and leaves out blank filters", async () => {
    stub.handler = () => ({ body: page([]) });

    await stub.client().pets.list({
      updatedSince: new Date("2026-11-01T12:00:00.000Z"),
      search: " ",
      status: [],
    });

    expect([...stub.requests[0].query]).toEqual([
      ["updated_since", "2026-11-01T12:00:00.000Z"],
    ]);
  });

  it("returns workspace fields as plain keys and checks the known ones", async () => {
    stub.handler = () => ({
      body: page([makePet({ favorite_toy: "Rope", kennel: 12 })]),
    });

    const { data } = await stub.client().pets.list();
    expect(data[0]).toMatchObject({ favorite_toy: "Rope", kennel: 12 });

    stub.handler = () => ({
      body: page([makePet(), { ...makePet(), breed: "Lab" }]),
    });
    await expect(stub.client().pets.list()).rejects.toThrow(
      "data[1].breed must be a list of strings.",
    );
  });

  it("accepts a pet without the fields its form hides, but not without its core keys", async () => {
    const {
      breed: _breed,
      photos: _photos,
      microchip_id: _chip,
      ...hidden
    } = makePet();
    stub.handler = () => ({ body: page([hidden]) });
    expect((await stub.client().pets.list()).data[0]).not.toHaveProperty(
      "breed",
    );

    const { visible_to_adopters: _visible, ...broken } = makePet();
    stub.handler = () => ({ body: page([broken]) });
    await expect(stub.client().pets.list()).rejects.toThrow(
      "data[0].visible_to_adopters must be true or false.",
    );
  });
});

describe("legacy and closed values", () => {
  it("reads a legacy pet whose core fields are null", async () => {
    stub.handler = () => ({
      body: page([
        makePet({
          name: null,
          species: null,
          sex: null,
          age_category: null,
          status: null,
        }),
      ]),
    });

    const [pet] = (await stub.client().pets.list()).data;

    expect(pet).toMatchObject({
      name: null,
      species: null,
      sex: null,
      age_category: null,
      status: null,
    });
  });

  it("reads staff-added temperaments and compatibilities as they are", async () => {
    stub.handler = () => ({
      body: makePet({
        temperaments: ["playful", "Loves rides"],
        good_with: ["Chickens"],
      }),
    });

    expect(await stub.client().pets.get(PET_ID)).toMatchObject({
      temperaments: ["playful", "Loves rides"],
      good_with: ["Chickens"],
    });
  });

  it.each([
    [{ species: "dragon" }, "pet.species must be one of: dog, cat"],
    [{ sex: "M" }, "pet.sex must be one of: male, female, unknown"],
    [{ size: "xLarge" }, "pet.size must be one of: x_small"],
    [
      { health: "fine" },
      "pet.health must be one of: unknown, poor, good, great.",
    ],
    [{ age_category: "youngest" }, "pet.age_category must be one of: baby"],
    [
      { birthday_estimated: undefined },
      "pet.birthday_estimated must be true or false.",
    ],
    [
      { status_change_notes: undefined },
      "pet.status_change_notes must be a string or null.",
    ],
  ])("refuses a pet with %o", async (overrides, message) => {
    stub.handler = () => ({ body: { ...makePet(), ...overrides } });

    await expect(stub.client().pets.get(PET_ID)).rejects.toThrow(message);
  });
});

describe("pets.listAll", () => {
  it("pages by cursor until nextCursor is null, keeping the filters", async () => {
    stub.handler = (req) => {
      const cursor = req.query.get("cursor");
      return {
        body: page(
          cursor
            ? [makePet({ id: "p3" })]
            : [makePet(), makePet({ id: PET_ID_2 })],
          {
            limit: 2,
            total: 3,
            hasMore: !cursor,
            nextCursor: cursor ? null : "opaque-2",
          },
        ),
      };
    };

    const ids: string[] = [];
    for await (const pet of stub
      .client()
      .pets.listAll({ status: ["available", "hold"], limit: 2 })) {
      ids.push(pet.id);
    }

    expect(ids).toEqual([PET_ID, PET_ID_2, "p3"]);
    expect(stub.requests.map((r) => r.query.get("cursor"))).toEqual([
      null,
      "opaque-2",
    ]);
    expect(stub.requests.every((r) => !r.query.has("offset"))).toBe(true);
    expect(stub.requests[1].query.getAll("status")).toEqual([
      "available",
      "hold",
    ]);
  });

  it("asks for pages of 100 unless given a limit", async () => {
    stub.handler = () => ({ body: page([]) });

    for await (const _pet of stub.client().pets.listAll()) {
      expect.unreachable();
    }

    expect(stub.requests[0].query.get("limit")).toBe("100");
  });

  it("refuses offset and cursor, which it manages itself", () => {
    expect(() => stub.client().pets.listAll({ offset: 20 } as never)).toThrow(
      "pets.listAll pages by itself: leave out offset and cursor",
    );
  });
});

describe("pets.get", () => {
  it("fetches by ID or URL-encoded custom_id", async () => {
    stub.handler = () => ({ body: makePet() });
    const pets = stub.client().pets;

    const pet = await pets.get(` ${PET_ID} `);
    await pets.get("DOG 2026/001");

    expect(stub.requests.map((req) => req.path)).toEqual([
      `/api/pets/${PET_ID}`,
      "/api/pets/DOG%202026%2F001",
    ]);
    expect(pet).toMatchObject({
      id: PET_ID,
      weight: "45lbs",
      age_years: 1,
      photos: ["https://example.com/max.jpg"],
    });
  });

  it("sends include_internal and public_only only when asked", async () => {
    stub.handler = ({ query }) => ({
      body: makePet(
        query.get("include_internal") === "true"
          ? { microchip_id: "985112003456789" }
          : {},
      ),
      headers: PUBLIC_ONLY,
    });
    const pets = stub.client().pets;

    expect(
      (await pets.get(PET_ID, { includeInternal: true })).microchip_id,
    ).toBe("985112003456789");
    await pets.get(PET_ID, { publicOnly: true });
    await pets.get(PET_ID);

    expect(stub.requests.map((req) => req.query.toString())).toEqual([
      "include_internal=true",
      "public_only=true",
      "",
    ]);
  });

  it("passes a public_only 404 through as pet_not_found", async () => {
    stub.handler = () => ({
      status: 404,
      body: { error: "Pet not found", code: "pet_not_found" },
    });

    await expect(
      stub.client().pets.get(PET_ID, { publicOnly: true }),
    ).rejects.toMatchObject({
      status: 404,
      code: "pet_not_found",
    });
  });

  it("rejects a blank ID without a request", async () => {
    const client = stub.client();
    await expect(client.pets.get("")).rejects.toThrow("Pet ID is required");
    await expect(client.pets.get("   ")).rejects.toThrow("Pet ID is required");
    expect(stub.requests).toHaveLength(0);
  });
});

describe("pets.create", () => {
  it("posts the pet as given, workspace fields included, with a UUID idempotency key", async () => {
    stub.handler = () => ({ body: makePet() });
    const input = {
      ...MINIMAL_PET_INPUT,
      size: "x_small",
      good_with: ["first_time_owners"],
      adoption_fee: 250,
      description: null,
      favorite_toy: "Rope",
    } as const;

    const pet = await stub.client().pets.create(input);

    const req = stub.requests[0];
    expect(req.method).toBe("POST");
    expect(req.path).toBe("/api/pets");
    expect(req.headers["idempotency-key"]).toMatch(UUID_PATTERN);
    expect(req.body).toEqual(input);
    expect(pet.id).toBe(PET_ID);
  });

  it("accepts a create answered with 201 or 200", async () => {
    stub.sequence({ body: makePet() }, { status: 200, body: makePet() });
    const client = stub.client();

    expect((await client.pets.create(MINIMAL_PET_INPUT)).id).toBe(PET_ID);
    expect((await client.pets.create(MINIMAL_PET_INPUT)).id).toBe(PET_ID);
  });

  it("creates from a pet it read, leaving read-only keys for the API to ignore", async () => {
    stub.handler = () => ({ body: makePet() });
    const pet = makePet();

    await stub.client().pets.create(pet as PetInput, {
      idempotencyKey: "submission-42",
    });

    expect(stub.requests[0].body).toEqual(pet);
    expect(stub.requests[0].headers["idempotency-key"]).toBe("submission-42");
  });

  it.each(["name", "species", "sex", "age_category", "status"])(
    "requires %s",
    async (field) => {
      await expect(
        stub
          .client()
          .pets.create({ ...MINIMAL_PET_INPUT, [field]: " " } as never),
      ).rejects.toThrow(`Pet is missing required fields: ${field}`);
      expect(stub.requests).toHaveLength(0);
    },
  );

  it("names every missing required field at once, and refuses a non-object", async () => {
    await expect(
      stub.client().pets.create({ name: "Max" } as never),
    ).rejects.toThrow(
      "Pet is missing required fields: species, sex, age_category, status",
    );
    await expect(stub.client().pets.create(null as never)).rejects.toThrow(
      "Pet must be an object",
    );
    expect(stub.requests).toHaveLength(0);
  });
});

describe("pets.update", () => {
  it("patches the given keys, URL-encoding the identifier", async () => {
    stub.handler = () => ({ body: makePet() });

    await stub.client().pets.update("DOG 2026/001", {
      description: "New bio",
      favorite_toy: null,
    });

    const req = stub.requests[0];
    expect(req.method).toBe("PATCH");
    expect(req.path).toBe("/api/pets/DOG%202026%2F001");
    expect(req.body).toEqual({ description: "New bio", favorite_toy: null });
    expect(req.headers["idempotency-key"]).toMatch(UUID_PATTERN);
  });

  it("sends back a pet it read with one field changed", async () => {
    const pet = makePet();
    stub.handler = () => ({
      body: { ...pet, description: "Loves long walks" },
    });

    const updated = await stub
      .client()
      .pets.update(pet.id, { ...pet, description: "Loves long walks" });

    expect(stub.requests[0].body).toEqual({
      ...pet,
      description: "Loves long walks",
    });
    expect(updated.description).toBe("Loves long walks");
  });

  it("refuses null for visible_to_adopters and template_id, which always have a value", async () => {
    await expect(
      stub.client().pets.update(PET_ID, {
        visible_to_adopters: null,
        template_id: null,
        weight: null,
      } as never),
    ).rejects.toThrow(
      "Pet fields can't be cleared: visible_to_adopters, template_id",
    );
    expect(stub.requests).toHaveLength(0);
  });

  it("sends back a legacy pet's null core fields for the API to compare", async () => {
    const legacy = makePet({
      name: null,
      sex: null,
      age_category: null,
      status: null,
    });
    stub.handler = () => ({ body: { ...legacy, description: "Calm" } });

    const updated = await stub
      .client()
      .pets.update(legacy.id, { ...legacy, description: "Calm" });

    expect(stub.requests[0].body).toMatchObject({
      name: null,
      sex: null,
      age_category: null,
      status: null,
    });
    expect(updated.age_category).toBeNull();
  });

  it("refuses an empty update", async () => {
    await expect(stub.client().pets.update(PET_ID, {})).rejects.toThrow(
      "Pet changes must include at least one field",
    );
    await expect(
      stub.client().pets.update(PET_ID, { description: undefined }),
    ).rejects.toThrow("at least one field");
    expect(stub.requests).toHaveLength(0);
  });

  it("sends expectedUpdatedAt, a string or a Date, as X-Expected-Updated-At", async () => {
    stub.handler = () => ({ body: makePet() });
    const pets = stub.client().pets;

    await pets.update(
      PET_ID,
      { description: "new" },
      { expectedUpdatedAt: "2026-11-28T21:28:11.123456+00:00" },
    );
    await pets.update(
      PET_ID,
      { description: "new" },
      { expectedUpdatedAt: new Date("2026-11-28T21:28:11.123Z") },
    );
    await pets.update(
      PET_ID,
      { description: "new" },
      { expectedUpdatedAt: " " },
    );

    expect(
      stub.requests.map((req) => req.headers["x-expected-updated-at"]),
    ).toEqual([
      "2026-11-28T21:28:11.123456+00:00",
      "2026-11-28T21:28:11.123Z",
      undefined,
    ]);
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

    const pending = stub
      .client()
      .pets.update(
        PET_ID,
        { description: "new" },
        { expectedUpdatedAt: "2026-11-28T21:28:11.123456+00:00" },
      );

    await expect(pending).rejects.toBeInstanceOf(PawPlacerApiError);
    await expect(pending).rejects.toMatchObject({
      name: "PawPlacerStaleUpdateError",
      status: 412,
      code: "stale_update",
      requestId: "req-412",
      currentUpdatedAt: "2026-11-28T21:30:00.654321+00:00",
    });
    expect(stub.requests).toHaveLength(1);
  });

  it("keeps other 412 responses as plain PawPlacerApiError", async () => {
    stub.handler = () => ({
      status: 412,
      body: { error: "Nope", code: "other" },
    });

    await expect(
      stub.client().pets.update(PET_ID, { description: "new" }),
    ).rejects.toMatchObject({ name: "PawPlacerApiError", code: "other" });
  });
});

describe("pets.getForm", () => {
  it("returns the workspace name and the fields, with options as values and labels", async () => {
    const fields = [
      makeField({
        key: "size",
        label: "Size",
        type: "select",
        options: [
          { value: "x_small", label: "Extra Small" },
          { value: "small", label: "Small" },
        ],
      }),
      makeField({
        key: "breed",
        label: "Breed",
        type: "multi_select",
        options_by_species: {
          dog: [{ value: "Labrador Retriever", label: "Labrador Retriever" }],
        },
      }),
      makeField({ key: "microchip_id", label: "Microchip", internal: true }),
    ];
    stub.handler = () => ({ body: makePetFormBody({ fields }) });

    expect(await stub.client().pets.getForm()).toEqual({
      workspace: { name: "Demo Rescue" },
      fields,
    });
    expect(stub.requests[0].path).toBe("/api/pets/custom-fields");
    expect([...stub.requests[0].query]).toEqual([]);
  });

  it("loads the form a pet uses by its template_id", async () => {
    stub.handler = () => ({ body: makePetFormBody() });
    const pet = makePet();

    await stub.client().pets.getForm(pet.template_id);

    expect([...stub.requests[0].query]).toEqual([
      ["template", pet.template_id],
    ]);
  });

  it("refuses a pet ID or custom_id in place of a template ID", async () => {
    await expect(stub.client().pets.getForm("DOG-2026-001")).rejects.toThrow(
      "pets.getForm takes a form's template ID, such as a pet's template_id, not a pet ID",
    );
    expect(stub.requests).toHaveLength(0);
  });

  it("reports all contact errors before a form is submitted", () => {
    expect(
      placementContactErrors("adopter", {
        name: "",
        email: "bad",
        status: "blocked",
      }),
    ).toMatchObject({
      name: expect.any(String),
      email: expect.any(String),
      status: expect.any(String),
    });
    expect(
      placementContactErrors("foster", {
        name: "Alex",
        capacity: -1,
        status: "inactive",
      }),
    ).toMatchObject({
      capacity: expect.any(String),
      status: expect.any(String),
    });
    expect(
      placementContactErrors("reclaim_owner", {
        type: "volunteer",
        id: PET_ID,
      }),
    ).toEqual({});
    expect(
      placementContactErrors("adopter", { id: PET_ID, name: "Alex" }),
    ).toHaveProperty("id");
  });

  it("keeps placement metadata on workspace status options", async () => {
    const options = [
      {
        value: "adopted",
        label: "Forever home",
        person_field: "adopter",
        person_required: true,
      },
      { value: "fostered", label: "In foster care", person_field: "foster" },
    ] as const;
    const status = makeField({
      key: "status",
      type: "select",
      options: [...options],
    });
    stub.handler = () => ({ body: makePetFormBody({ fields: [status] }) });
    expect((await stub.client().pets.getForm()).fields[0].options).toEqual(
      options,
    );
  });

  it("returns every status, marking the ones a write can't set", async () => {
    const status = makeField({
      key: "status",
      label: "Status",
      type: "select",
      required: true,
      options: [
        { value: "available", label: "Available" },
        { value: "adopted", label: "Adopted", settable: false },
      ],
    });
    stub.handler = () => ({ body: makePetFormBody({ fields: [status] }) });

    const form = await stub.client().pets.getForm();

    expect(
      form.fields[0].options
        ?.filter((option) => option.settable !== false)
        .map((option) => option.value),
    ).toEqual(["available"]);
  });

  it.each([
    [
      { fields: [{ ...makeField(), options: ["small"] }] },
      "fields[0].options[0] must be an object",
    ],
    [
      { fields: [{ ...makeField(), required: undefined }] },
      "fields[0].required must be true or false.",
    ],
    [
      {
        fields: [
          {
            ...makeField(),
            options_by_species: { dog: [{ value: 1, label: "x" }] },
          },
        ],
      },
      "options_by_species.dog[0].value must be a string.",
    ],
    [{ workspace: undefined }, "pet form response.workspace must be an object"],
    [
      { fields: [{ ...makeField(), type: "textarea" }] },
      "fields[0].type must be one of: text, long_text",
    ],
    [
      {
        fields: [
          {
            ...makeField(),
            options: [{ value: "a", label: "A", settable: true }],
          },
        ],
      },
      "fields[0].options[0].settable must be false.",
    ],
  ])("rejects a malformed form %#", async (overrides, message) => {
    stub.handler = () => ({ body: makePetFormBody(overrides) });

    await expect(stub.client().pets.getForm()).rejects.toThrow(message);
  });
});

describe("pet placements", () => {
  it("sends inline adopter fields, dates and the update guard in one write", async () => {
    stub.handler = () => ({ body: makePet({ status: "adopted" }) });
    const adoption = {
      status: "adopted",
      outcome_date: "2026-11-01",
      adopter: { name: "Kai", email: "kai+home@example.org", home_check: true },
    };
    await stub.client().pets.update("P-1", adoption, {
      expectedUpdatedAt: "2026-11-01T12:00:00Z",
    });
    expect(stub.requests[0].body).toEqual(adoption);
    expect(stub.requests[0].headers["x-expected-updated-at"]).toBe(
      "2026-11-01T12:00:00Z",
    );
    expect(stub.requests[0].headers["idempotency-key"]).toBeTruthy();
  });

  it("supports existing contacts, optional foster details, reclaims and adopted echoes", async () => {
    stub.handler = () => ({ body: makePet() });
    const pets = stub.client().pets;
    await pets.create({
      ...MINIMAL_PET_INPUT,
      status: "adopted",
      adopter: { id: PET_ID_2 },
    });
    await pets.update(PET_ID, { status: "fostered" });
    await pets.update(PET_ID, {
      status: "fostered",
      foster: { name: "Sky", capacity: 2 },
      foster_start_date: "2026-11-01",
    });
    await pets.update(PET_ID, {
      status: "returned_to_owner",
      reclaim_owner: { type: "volunteer", id: PET_ID_2 },
    });
    await pets.update(PET_ID, { status: "adopted", description: "Updated" });
    expect(stub.requests).toHaveLength(5);
  });

  it("includes the next step when an update would enter Adopted without a contact", async () => {
    const hint = "Send adopter.name and adopter.email, or adopter.id.";
    const details = [
      { field: "adopter", error: "A name and valid email are required." },
    ];
    stub.handler = () => ({
      status: 422,
      body: {
        code: "pet_adoption_flow_required",
        error: "Adopted status must be set through the adoption flow.",
        hint,
        details,
      },
    });
    await expect(
      stub.client().pets.update(PET_ID, { status: "adopted" }),
    ).rejects.toMatchObject({
      message: expect.stringContaining(hint),
      hint,
      details,
      status: 422,
      code: "pet_adoption_flow_required",
    });
  });

  it("keeps existing workspace answers and rejects conflicting contact objects", async () => {
    stub.handler = () => ({ body: makePet() });
    const pets = stub.client().pets;
    const answers = {
      foster: false,
      adopter: "Kai",
      reclaim_owner: null,
      foster_start_date: ["Spring"],
    };
    await pets.update(PET_ID, answers);
    expect(stub.requests[0].body).toEqual(answers);
    for (const [changes, message] of [
      [{ foster: { name: "A" }, adopter: { id: PET_ID_2 } }, "only one"],
      [{ reclaim_owner: { type: "donor", name: "Sam" } }, "reclaim_owner.id"],
      [
        { reclaim_owner: { type: "guest", id: PET_ID_2 } },
        "reclaim_owner.type",
      ],
      [{ reclaim_owner: { name: "Sam", phone: 22 } }, "reclaim_owner"],
      [{ foster: { name: "Sam", pets: [] } }, "foster.pets"],
    ] as const) {
      await expect(pets.update(PET_ID, changes as never)).rejects.toThrow(
        message,
      );
    }
    expect(stub.requests).toHaveLength(1);
  });

  it("catches incomplete or ambiguous people before sending a request", async () => {
    const pets = stub.client().pets;
    await expect(
      pets.create({ ...MINIMAL_PET_INPUT, status: "adopted" }),
    ).rejects.toThrow("adopter.email");
    for (const email of [
      "",
      "a@b",
      "a@@b.com",
      "a..b@x.org",
      "a@b..com",
      "a@-x.org",
      "<a>@example.org",
    ]) {
      await expect(
        pets.update(PET_ID, {
          status: "adopted",
          adopter: { name: "Kai", email },
        }),
      ).rejects.toThrow("adopter.email");
    }
    await expect(
      pets.update(PET_ID, {
        status: "adopted",
        adopter: { name: " ", email: "a@b.co" },
      }),
    ).rejects.toThrow("adopter.name");
    await expect(
      pets.update(PET_ID, { status: "fostered", foster: { id: "bad" } }),
    ).rejects.toThrow("UUID");
    expect(stub.requests).toHaveLength(0);
  });
});
