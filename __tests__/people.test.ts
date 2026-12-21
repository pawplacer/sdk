import { describe, expect, it } from "vitest";

import { UUID_PATTERN } from "../src/input";
import type { PersonInput } from "../src/types";
import {
  MINIMAL_PET_INPUT,
  makeField,
  makePerson,
  PERSON_ID,
  PET_ID,
  PET_ID_2,
  page,
  useStubServer,
} from "./helpers";

const stub = useStubServer();

const APPLICATION_KEY = "6f1c2b9e-3a4d-4c5e-8f70-1a2b3c4d5e6f";

describe("people.list", () => {
  it("lists every type when no type is given", async () => {
    stub.handler = () => ({
      body: page([
        makePerson(),
        makePerson({ id: "p2", type: "foster", capacity: 2 }),
      ]),
    });

    const result = await stub.client().people.list();

    expect(Object.keys(result).sort()).toEqual([
      "data",
      "hasMore",
      "limit",
      "nextCursor",
      "offset",
      "total",
    ]);
    expect([...stub.requests[0].query]).toEqual([]);
    expect(result.data.map((person) => person.type)).toEqual([
      "adopter",
      "foster",
    ]);
  });

  it("repeats several types and statuses as query params", async () => {
    stub.handler = () => ({ body: page([]) });

    await stub.client().people.list({
      type: ["adopter", "foster"],
      status: ["active", "pending"],
      search: "Jane",
    });

    expect([...stub.requests[0].query]).toEqual([
      ["search", "Jane"],
      ["status", "active"],
      ["status", "pending"],
      ["type", "adopter"],
      ["type", "foster"],
    ]);
  });

  it("refuses a type it doesn't know before sending", async () => {
    const client = stub.client();
    await expect(
      client.people.list({ type: "donor" } as never),
    ).rejects.toThrow(
      `people.list type "donor" isn't one of: adopter, foster, surrender, volunteer`,
    );
    await expect(
      client.people.list({ type: ["adopter", "donor"] } as never),
    ).rejects.toThrow('"donor"');
    expect(stub.requests).toHaveLength(0);
  });

  it("narrows a person by type, and rejects malformed people", async () => {
    stub.handler = () => ({
      body: page([
        makePerson({
          type: "volunteer",
          skills: ["dog walking"],
          languages: [],
        }),
      ]),
    });
    const [person] = (await stub.client().people.list({ type: "volunteer" }))
      .data;
    expect(person.type === "volunteer" && person.skills).toEqual([
      "dog walking",
    ]);

    stub.handler = () => ({
      body: page([{ ...makePerson(), tags: null }]),
    });
    await expect(stub.client().people.list()).rejects.toThrow(
      "data[0].tags must be a list of strings.",
    );

    stub.handler = () => ({
      body: page([{ ...makePerson(), type: "donor" }]),
    });
    await expect(stub.client().people.list()).rejects.toThrow(
      "data[0].type must be one of",
    );

    stub.handler = () => ({
      body: page([makePerson({ type: "foster" })]),
    });
    await expect(stub.client().people.list()).rejects.toThrow(
      "data[0].capacity must be a number or null.",
    );

    stub.handler = () => ({
      body: page([makePerson({ status: "approved" })]),
    });
    await expect(stub.client().people.list()).rejects.toThrow(
      "data[0].status must be one of: pending",
    );
  });
});

describe("legacy people", () => {
  it("reads a person saved without a name", async () => {
    stub.handler = () => ({ body: makePerson({ name: null }) });

    expect((await stub.client().people.get(PERSON_ID)).name).toBeNull();
  });

  it("still needs a name to create one", async () => {
    await expect(
      stub.client().people.create({ type: "adopter", name: null } as never),
    ).rejects.toThrow("Person is missing required fields: name");
    expect(stub.requests).toHaveLength(0);
  });
});

describe("people.listAll", () => {
  it("pages by cursor until nextCursor is null", async () => {
    stub.handler = (req) => {
      const cursor = req.query.get("cursor");
      const next = cursor === null ? "c1" : cursor === "c1" ? "c2" : null;
      return {
        body: page(
          [
            makePerson({
              id: `p-${cursor ?? "0"}`,
              type: "foster",
              capacity: 1,
            }),
          ],
          {
            hasMore: next !== null,
            nextCursor: next,
          },
        ),
      };
    };

    const ids: string[] = [];
    for await (const person of stub
      .client()
      .people.listAll({ type: "foster", limit: 1 })) {
      ids.push(person.id);
    }

    expect(ids).toEqual(["p-0", "p-c1", "p-c2"]);
    expect(stub.requests.map((r) => r.query.getAll("type"))).toEqual([
      ["foster"],
      ["foster"],
      ["foster"],
    ]);
  });
});

describe("people.get", () => {
  it("fetches by ID alone, with workspace fields as plain keys", async () => {
    stub.handler = () => ({
      body: makePerson({ type: "foster", capacity: 3, home_type: "house" }),
    });

    const person = await stub.client().people.get(PERSON_ID);

    expect(stub.requests[0].path).toBe(`/api/people/${PERSON_ID}`);
    expect([...stub.requests[0].query]).toEqual([]);
    expect(person).toMatchObject({
      type: "foster",
      capacity: 3,
      home_type: "house",
    });
  });

  it("explains that the type argument is gone, and validates the ID", async () => {
    const client = stub.client();
    await expect(
      client.people.get(PERSON_ID, "foster" as never),
    ).rejects.toThrow(
      "people.get takes no type in 3.0: pass only the person's ID.",
    );
    await expect(client.people.get(" ")).rejects.toThrow(
      "Person ID is required",
    );
    expect(stub.requests).toHaveLength(0);
  });
});

describe("people.create", () => {
  it("posts the person as given, workspace fields included, with an idempotency key", async () => {
    stub.handler = () => ({ body: makePerson() });
    const input = {
      type: "adopter",
      name: "Jane Smith",
      email: "jane@example.com",
      phone: null,
      status: "active",
      home_type: "house",
    } as const;

    await stub.client().people.create(input);

    const req = stub.requests[0];
    expect(req.method).toBe("POST");
    expect(req.path).toBe("/api/people");
    expect(req.headers["idempotency-key"]).toMatch(UUID_PATTERN);
    expect(req.body).toEqual(input);
  });

  it.each<[Record<string, unknown>, string]>([
    [{ type: undefined }, "Person type is required"],
    [{ type: "donor" }, `Person type "donor" isn't one of`],
    [{ name: "  " }, "Person is missing required fields: name"],
  ])("refuses %o", async (fields, message) => {
    await expect(
      stub.client().people.create({ type: "adopter", name: "Jane", ...fields }),
    ).rejects.toThrow(message);
    expect(stub.requests).toHaveLength(0);
  });

  it("refuses tags alongside an application", async () => {
    await expect(
      stub.client().people.create({
        type: "adopter",
        name: "Jane",
        tags: ["Repeat adopter"],
        application: { pet_ids: [PET_ID] },
      }),
    ).rejects.toThrow("Person tags can't be sent with an application");
    expect(stub.requests).toHaveLength(0);
  });

  it.each(["adopter", "foster", "volunteer"] as const)(
    "creates a pending %s prescreen",
    async (type) => {
      stub.handler = () => ({
        body: makePerson({ type, status: "pending", capacity: null }),
      });
      const payload = {
        type,
        name: "Jane",
        email: "jane@example.com",
        prescreen: true,
      };
      await stub.client().people.create(payload);
      expect(stub.requests[0].body).toEqual(payload);
    },
  );
  it("rejects incomplete or conflicting prescreens", async () => {
    const payload = { type: "adopter", name: "Jane", prescreen: true } as const;
    await expect(stub.client().people.create(payload)).rejects.toThrow("email");
    await expect(
      stub.client().people.create({
        ...payload,
        email: "jane@example.com",
        application: { pet_ids: [] },
      }),
    ).rejects.toThrow("pending");
    expect(stub.requests).toHaveLength(0);
  });

  describe("applications", () => {
    const application = { pet_ids: [PET_ID], terms_accepted: true } as const;

    it.each(["adopter", "foster"] as const)(
      "submits a general %s application",
      async (type) => {
        const saved = {
          id: "app-1",
          pet_ids: [],
          submitted_at: "2026-01-01T00:00:00Z",
        };
        stub.handler = () => ({
          body: makePerson({
            type,
            status: "pending",
            capacity: null,
            application: saved,
          }),
        });
        const person = await stub.client().people.create({
          type,
          name: "Jane",
          application: { pet_ids: [] },
        });
        expect(stub.requests[0].body).toEqual({
          type,
          name: "Jane",
          application: { pet_ids: [] },
        });
        expect(person.application).toEqual(saved);
      },
    );

    it("submits an adopter application", async () => {
      stub.handler = () => ({
        body: makePerson({
          status: "pending",
          application: {
            id: "app-1",
            pet_ids: [PET_ID],
            submitted_at: "2026-01-01T00:00:00Z",
          },
        }),
      });

      const person = await stub.client().people.create(
        {
          type: "adopter",
          name: "Jane",
          application: {
            ...application,
            template_id: "tpl-1",
            external_user_id: "u-1",
          },
        },
        { idempotencyKey: APPLICATION_KEY },
      );

      expect(stub.requests[0].body).toMatchObject({
        application: {
          pet_ids: [PET_ID],
          terms_accepted: true,
          template_id: "tpl-1",
          external_user_id: "u-1",
        },
      });
      expect(stub.requests[0].headers["idempotency-key"]).toBe(APPLICATION_KEY);
      expect(person.application?.id).toBe("app-1");
    });

    it.each<[Record<string, unknown>, string]>([
      [{ pet_ids: "x" }, "pet_ids must be a list of pet UUIDs."],
      [{ pet_ids: ["not-a-uuid"] }, "pet_ids must be a list of pet UUIDs."],
      [{ pet_ids: null }, "pet_ids must be a list of pet UUIDs."],
      [{ pet_ids: [PET_ID, PET_ID.toUpperCase()] }, "pet_ids must be unique"],
      [{ terms: true }, "Unknown person application field: terms"],
    ])("refuses application %o", async (overrides, message) => {
      await expect(
        stub.client().people.create({
          type: "adopter",
          name: "Jane",
          application: { ...application, ...overrides } as never,
        }),
      ).rejects.toThrow(message);
      expect(stub.requests).toHaveLength(0);
    });

    it("leaves the pet limit and terms to the form", async () => {
      stub.handler = () => ({
        status: 400,
        body: { error: "Too many pets selected", code: "validation_failed" },
      });
      const petIds = Array.from({ length: 6 }, (_, i) =>
        PET_ID.replace(/1$/, String(i)),
      );

      await expect(
        stub.client().people.create({
          type: "adopter",
          name: "Jane",
          application: { pet_ids: petIds },
        }),
      ).rejects.toMatchObject({ status: 400, code: "validation_failed" });
      expect(stub.requests[0].body).toEqual({
        type: "adopter",
        name: "Jane",
        application: { pet_ids: petIds },
      });
    });

    it("only allows applications for adopters and fosters", async () => {
      await expect(
        stub.client().people.create({
          type: "volunteer",
          name: "Val",
          application,
        } as never),
      ).rejects.toThrow('only be sent when type is "adopter" or "foster"');
    });

    it("sends a printable ASCII idempotency key exactly as given, UUID or not", async () => {
      stub.handler = () => ({
        body: makePerson({ type: "foster", capacity: null }),
      });
      const client = stub.client();
      const input = {
        type: "foster",
        name: "Bob",
        email: "bob@example.com",
        application,
      } as const;

      await client.people.create(input, { idempotencyKey: "form:42" });
      await client.people.create(input, { idempotencyKey: APPLICATION_KEY });
      await client.people.create(input);

      const keys = stub.requests.map(
        (request) => request.headers["idempotency-key"],
      );
      expect(keys[0]).toBe("form:42");
      expect(keys[1]).toBe(APPLICATION_KEY);
      expect(keys[2]).toMatch(UUID_PATTERN);
    });
  });

  describe("surrenders", () => {
    it("sends new and existing pets together in one idempotent write", async () => {
      stub.handler = () => ({
        body: makePerson({ type: "surrender", pet_ids: [PET_ID_2, PET_ID] }),
      });
      const input: PersonInput = {
        type: "surrender",
        name: "Sam",
        pets: [
          {
            create: { ...MINIMAL_PET_INPUT, favorite_toy: "Rope" },
            reason: "Moving",
            urgency: "high",
          },
          { pet_id: PET_ID, notes: "Existing profile" },
        ],
      };

      const surrender = await stub
        .client()
        .people.create(input, { idempotencyKey: "intake-7" });

      expect(stub.requests).toHaveLength(1);
      expect(stub.requests[0].headers["idempotency-key"]).toBe("intake-7");
      expect(stub.requests[0].body).toEqual(input);
      expect(surrender.pet_ids).toEqual([PET_ID_2, PET_ID]);
    });

    it.each<[unknown, string]>([
      [[], "Surrender pets must be a list of at least one pet."],
      [
        [{ create: MINIMAL_PET_INPUT }, { reason: "no pet" }],
        "Surrender pet at index 1 needs pet_id, create, or a name or species",
      ],
      [
        [{ pet_id: PET_ID, create: MINIMAL_PET_INPUT }],
        "takes pet_id or create, not both",
      ],
      [
        [{ pet_id: PET_ID, name: "Biscuit" }],
        "describes the pet (name) beside pet_id",
      ],
      [
        [{ create: MINIMAL_PET_INPUT, species: "cat" }],
        "Put the pet's fields inside create",
      ],
      [
        [{ create: { name: "Max" } }],
        "Surrender pet at index 0 create is missing required fields: species",
      ],
      [
        [{ pet_id: PET_ID, urgent: true }],
        "Unknown surrender pet field: urgent",
      ],
      [["x"], "Surrender pet at index 0 must be an object"],
    ])("refuses pets %o", async (pets, message) => {
      await expect(
        stub.client().people.create({
          type: "surrender",
          name: "Sam",
          pets: pets as never,
        }),
      ).rejects.toThrow(message);
      expect(stub.requests).toHaveLength(0);
    });

    it("describes a pet for staff to review, without creating one", async () => {
      stub.handler = () => ({
        body: makePerson({ type: "surrender" }),
      });
      const input: PersonInput = {
        type: "surrender",
        name: "Sam Rivera",
        email: "sam@example.com",
        pets: [
          {
            name: "Biscuit",
            species: "cat",
            sex: "male",
            age_category: "senior",
            age_years: 11,
            age_months: 4,
            spayed: true,
            behavior_notes: "Shy with dogs",
            reason: "Moving abroad",
            urgency: "high",
          },
        ],
      };

      const surrender = await stub.client().people.create(input);

      expect(stub.requests[0].body).toEqual(input);
      expect(surrender.pet_ids).toBeUndefined();
    });

    it("refuses pets on other types and alongside an application", async () => {
      const client = stub.client();
      await expect(
        client.people.create({
          type: "adopter",
          name: "Jane",
          pets: [{ pet_id: PET_ID }],
        } as never),
      ).rejects.toThrow('only be sent when type is "surrender"');
      await expect(
        client.people.create({
          type: "adopter",
          name: "Jane",
          pets: [{ pet_id: PET_ID }],
          application: { pet_ids: [PET_ID] },
        } as never),
      ).rejects.toThrow("can't be sent together");
      expect(stub.requests).toHaveLength(0);
    });
  });
});

describe("people.getForm", () => {
  it("returns a type's fields and its application settings", async () => {
    const application = {
      enabled: true,
      pet_selection_enabled: true,
      max_pets: 1,
      terms_required: false,
      template_id: PET_ID,
    };
    const fields = [
      makeField({
        key: "has_yard",
        label: "Do you have a yard?",
        type: "boolean",
        required: true,
      }),
    ];
    stub.handler = () => ({ body: { type: "adopter", fields, application } });

    expect(await stub.client().people.getForm("adopter")).toEqual({
      type: "adopter",
      fields,
      application,
    });
    expect(stub.requests[0].path).toBe("/api/people/custom-fields");
    expect(stub.requests[0].query.get("type")).toBe("adopter");
  });

  it("needs a type", async () => {
    await expect(
      stub.client().people.getForm(undefined as never),
    ).rejects.toThrow("people.getForm type is required");
  });
});
