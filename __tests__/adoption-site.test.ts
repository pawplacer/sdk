import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  makeField,
  makePerson,
  makePet,
  makePetFormBody,
  PET_ID,
  page,
  type RecordedRequest,
  type StubResponse,
  useStubServer,
} from "./helpers";

const stub = useStubServer();

const ADOPTER_FORM = {
  type: "adopter",
  fields: [
    makeField({ key: "name", label: "Full name", required: true }),
    makeField({ key: "email", label: "Email", type: "email", required: true }),
    makeField({
      key: "home_type",
      label: "Home type",
      type: "select",
      required: true,
      options: [
        { value: "house", label: "House" },
        { value: "apartment", label: "Apartment" },
      ],
    }),
    makeField({
      key: "tags",
      label: "Tags",
      type: "multi_select",
      options: [],
    }),
    makeField({ key: "staff_notes", label: "Staff notes", internal: true }),
  ],
  application: {
    enabled: true,
    pet_selection_enabled: true,
    max_pets: 2,
    terms_required: true,
    template_id: "tpl-adopter",
  },
};

const PET_FORM = makePetFormBody({
  fields: [
    makeField({
      key: "species",
      label: "Species",
      type: "select",
      options: [{ value: "dog", label: "Dog" }],
    }),
    makeField({
      key: "size",
      label: "Size",
      type: "select",
      options: [{ value: "x_small", label: "Extra Small" }],
    }),
    makeField({
      key: "good_with_children",
      label: "Good with children",
      type: "boolean",
    }),
    makeField({
      key: "housetrained",
      label: "Housetrained",
      type: "boolean",
    }),
    makeField({
      key: "shots_current",
      label: "Shots current",
      type: "boolean",
    }),
  ],
});

function api(request: RecordedRequest): StubResponse {
  const publicOnly = { "x-pawplacer-public-only": "true" };
  switch (`${request.method} ${request.path}`) {
    case "GET /api/pets/custom-fields":
      return { body: PET_FORM };
    case "GET /api/people/custom-fields":
      return { body: ADOPTER_FORM };
    case "GET /api/contracts":
      return {
        body: {
          type: "adopter",
          content: "# Adoption terms",
          updated_at: null,
        },
      };
    case "GET /api/pets":
      return {
        body: page(
          [
            makePet({
              size: "x_small",
              good_with_children: true,
              housetrained: false,
              shots_current: null,
            }),
          ],
          {
            total: 13,
            hasMore: true,
          },
        ),
        headers: publicOnly,
      };
    case `GET /api/pets/${PET_ID}`:
      return {
        body: makePet({
          size: "x_small",
          good_with_children: true,
          housetrained: false,
          shots_current: null,
        }),
        headers: publicOnly,
      };
    case "POST /api/people":
      return {
        body: makePerson({
          status: "pending",
          application: {
            id: "app-1",
            pet_ids: [PET_ID],
            submitted_at: "2026-12-07T12:00:00Z",
          },
        }),
      };
    default:
      return {
        status: 404,
        body: { error: "Pet not found", code: "pet_not_found" },
      };
  }
}

let site: Server;
let base = "";

beforeAll(async () => {
  stub.handler = api;
  vi.stubEnv("PAWPLACER_API_KEY", "test-key");
  vi.stubEnv("PAWPLACER_API_URL", stub.url);
  vi.stubEnv("PORT", "0");
  site = (await import("../examples/adoption-site")).server;
  if (!site.listening)
    await new Promise((resolve) => site.once("listening", resolve));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise((resolve) => site.close(resolve));
});

const application = {
  submissionId: "form-load-42",
  petIds: [PET_ID],
  name: "Jane Smith",
  email: "jane@example.com",
  termsAccepted: true,
  answers: { home_type: "house" },
};

function post(body: unknown, raw = JSON.stringify(body)) {
  return fetch(`${base}/applications`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw,
  });
}

function failWith(
  status: number,
  code: string,
  headers: Record<string, string> = {},
) {
  stub.handler = (request) =>
    request.method === "POST" || request.path === "/api/pets"
      ? {
          status,
          body: { error: `internal detail for ${code}`, code },
          headers,
        }
      : api(request);
}

describe("examples/adoption-site.ts", () => {
  it("lists public pets with facts labelled from the form it loaded once", async () => {
    stub.handler = api;
    const response = await fetch(`${base}/pets?page=2`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      total: 13,
      hasMore: true,
      pets: [
        {
          id: PET_ID,
          name: "Max",
          photo: "https://example.com/max.jpg",
          fee: "250",
          facts: [
            { label: "Species", value: "Dog" },
            { label: "Size", value: "Extra Small" },
            { label: "Good with children", value: "Yes" },
            { label: "Housetrained", value: "No" },
          ],
        },
      ],
    });
    expect(stub.requests.map((request) => request.path)).toEqual(["/api/pets"]);
    expect(stub.requests[0].query.get("public_only")).toBe("true");
    expect(stub.requests[0].query.get("offset")).toBe("12");
  });

  it("serves a listing page from its cache for a minute", async () => {
    stub.handler = api;

    await fetch(`${base}/pets?page=3`);
    await fetch(`${base}/pets?page=3`);

    expect(stub.requests).toHaveLength(1);
  });

  it.each(["0", "-1", "1.5", "two", "501"])(
    "refuses page=%s",
    async (value) => {
      const response = await fetch(`${base}/pets?page=${value}`);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "page must be a whole number from 1 to 500.",
      });
      expect(stub.requests).toHaveLength(0);
    },
  );

  it("shows a profile, and answers 404 for a pet that isn't public", async () => {
    stub.handler = api;
    const profile = await fetch(`${base}/pets/${PET_ID}`);
    const missing = await fetch(`${base}/pets/not-listed`);

    expect(profile.status).toBe(200);
    expect(await profile.json()).toMatchObject({
      name: "Max",
      description: "Friendly dog",
    });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({
      error: "That pet isn't available.",
    });
  });

  it("serves the application form: the form's questions beyond name and email, and the terms", async () => {
    const response = await fetch(`${base}/application-form`);

    expect(response.status).toBe(200);
    const form = (await response.json()) as {
      questions: { key: string }[];
    };
    expect(
      form.questions.map((question: { key: string }) => question.key),
    ).toEqual(["home_type"]);
    expect(form.questions[0]).toMatchObject({
      label: "Home type",
      required: true,
      options: ADOPTER_FORM.fields[2].options,
    });
    expect(form).toMatchObject({ maxPets: 2, terms: "# Adoption terms" });
    expect(stub.requests).toHaveLength(0);
  });

  it("submits a general application without a pet", async () => {
    stub.handler = api;
    const response = await post({ ...application, petIds: [] });
    expect(response.status).toBe(201);
    expect(stub.requests[0].body).toMatchObject({
      application: { pet_ids: [] },
    });
  });

  it("submits an application once, keyed by the submission", async () => {
    stub.handler = api;
    const first = await post(application);
    const retried = await post(application);

    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ applicationId: "app-1" });
    expect(retried.status).toBe(201);
    const [sent, resent] = stub.requests;
    expect(sent.body).toEqual({
      name: "Jane Smith",
      email: "jane@example.com",
      home_type: "house",
      type: "adopter",
      application: {
        pet_ids: [PET_ID],
        template_id: "tpl-adopter",
        terms_accepted: true,
      },
    });
    expect(sent.headers["idempotency-key"]).toBe("form-load-42");
    expect(resent.headers["idempotency-key"]).toBe("form-load-42");
  });

  it.each([
    [
      { ...application, termsAccepted: "yes" },
      "Accept the adoption terms to apply.",
    ],
    [{ ...application, petIds: ["max"] }, "Send petIds as a list of pet IDs."],
    [{ ...application, petIds: "max" }, "Send petIds as a list of pet IDs."],
    [
      { ...application, petIds: [PET_ID, PET_ID, PET_ID] },
      "Choose up to 2 pets.",
    ],
    [{ ...application, submissionId: " " }, "submissionId is required."],
    [
      {
        ...application,
        answers: { ...application.answers, staff_notes: "VIP" },
      },
      "Unknown answers: staff_notes.",
    ],
    [
      { ...application, answers: { ...application.answers, tags: ["VIP"] } },
      "Unknown answers: tags.",
    ],
    [
      { ...application, answers: { name: "Jane Smith" } },
      "Unknown answers: name.",
    ],
    [
      { ...application, answers: {} },
      "Answer every required question: Home type.",
    ],
    [{ ...application, name: " " }, "name is required."],
    [{ ...application, email: "jane" }, "email isn't valid."],
    ["not an object", "Send the application as a JSON object."],
  ])(
    "refuses a bad application before calling PawPlacer %#",
    async (body, message) => {
      const response = await post(body);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: message });
      expect(stub.requests).toHaveLength(0);
    },
  );

  it("refuses a body that isn't JSON, and one that's too large", async () => {
    const malformed = await post(undefined, "{");
    const huge = await post({
      ...application,
      name: "x".repeat(70_000),
    });

    expect(malformed.status).toBe(400);
    expect(huge.status).toBe(413);
    expect(await huge.json()).toEqual({
      error: "The application is too large.",
    });
    expect(stub.requests).toHaveLength(0);
  });

  it.each([
    [400, "validation_failed", 400, "internal detail for validation_failed"],
    [422, "invalid_pets", 409, "One of those pets isn't available anymore."],
    [
      409,
      "form_changed",
      409,
      "The application form changed. Reload it and try again.",
    ],
    [
      409,
      "idempotency_conflict",
      409,
      "This application was already sent with other answers. Reload the form to start a new one.",
    ],
    [404, "form_unavailable", 503, "Applications are closed right now."],
    [403, "insufficient_scope", 503, "Applications are closed right now."],
  ])(
    "maps a %s %s from PawPlacer to %s",
    async (status, code, expected, message) => {
      failWith(status, code);
      const error = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      const response = await post(application);

      expect(response.status).toBe(expected);
      expect(await response.json()).toEqual({ error: message });
      expect(error).toHaveBeenCalledTimes(expected >= 500 ? 1 : 0);
    },
  );

  it("asks the browser to come back later when PawPlacer rate limits the site", async () => {
    failWith(429, "rate_limited", { "retry-after": "120" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await fetch(`${base}/pets?page=4`);

    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("120");
    expect(await response.json()).toEqual({
      error: "We're busy. Try again in a minute.",
    });
  });

  it("maps other PawPlacer errors to a 502 without leaking details", async () => {
    stub.handler = () => ({
      status: 500,
      body: { error: "database exploded at line 42", code: "internal_error" },
    });
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const response = await fetch(`${base}/pets?page=5`);

    expect(response.status).toBe(502);
    expect(await response.text()).toBe(
      '{"error":"PawPlacer couldn\'t answer. Try again soon."}',
    );
    expect(error).toHaveBeenCalled();
  });
});
