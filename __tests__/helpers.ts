import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, beforeEach } from "vitest";

import { PawPlacerClient } from "../src/client";
import type { FormField, PawPlacerConfig, Person, Pet } from "../src/types";

export interface RecordedRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: IncomingMessage["headers"];
  body: unknown;
}

export interface StubResponse {
  status?: number;
  body?: unknown;
  raw?: string;
  headers?: Record<string, string>;
  dropMidBody?: boolean;
  stallMidBody?: boolean;
}

type Handler = (req: RecordedRequest) => StubResponse | Promise<StubResponse>;

export function useStubServer() {
  let server: Server;
  const stub = {
    url: "",
    requests: [] as RecordedRequest[],
    handler: (() => ({
      status: 500,
      body: { error: "No handler" },
    })) as Handler,
    sequence(...responses: StubResponse[]) {
      let call = 0;
      stub.handler = () => responses[Math.min(call++, responses.length - 1)];
    },
    client(config: PawPlacerConfig = {}) {
      return new PawPlacerClient({
        apiKey: "test-key",
        apiUrl: stub.url,
        ...config,
      });
    },
  };

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const raw = Buffer.concat(chunks).toString();
      const url = new URL(req.url ?? "/", "http://localhost");
      const recorded: RecordedRequest = {
        method: req.method ?? "GET",
        path: url.pathname,
        query: url.searchParams,
        headers: req.headers,
        body: raw ? JSON.parse(raw) : undefined,
      };
      stub.requests.push(recorded);
      const {
        status = recorded.method === "POST" ? 201 : 200,
        body,
        raw: rawBody,
        headers = {},
        dropMidBody,
        stallMidBody,
      } = await stub.handler(recorded);
      if (dropMidBody || stallMidBody) {
        res.writeHead(status, {
          "x-api-version": "3.0.0",
          "content-type": "application/json",
          "content-length": "1000",
          ...headers,
        });
        res.write('{"data": [');
        const close = setTimeout(
          () => res.socket?.destroy(),
          dropMidBody ? 20 : 5000,
        );
        res.on("close", () => clearTimeout(close));
        return;
      }
      res.writeHead(status, {
        "x-api-version": "3.0.0",
        ...(body !== undefined || rawBody !== undefined
          ? { "content-type": "application/json" }
          : {}),
        ...headers,
      });
      res.end(
        rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    stub.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  beforeEach(() => {
    stub.requests = [];
    stub.handler = () => ({ status: 500, body: { error: "No handler" } });
  });

  afterAll(
    () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  );

  return stub;
}

export const PET_ID = "550e8400-e29b-41d4-a716-446655440001";
export const PET_ID_2 = "550e8400-e29b-41d4-a716-446655440002";
export const PERSON_ID = "7d2c6a10-4b8e-4f61-9a3d-2e5b8c1f0a11";

export function makePet(overrides: Partial<Pet> = {}): Pet {
  return {
    id: PET_ID,
    name: "Max",
    alternative_names: null,
    species: "dog",
    sex: "male",
    age_category: "young",
    birthday: "2025-03-14",
    birthday_estimated: false,
    age_years: 1,
    age_months: 8,
    size: "medium",
    weight: "45lbs",
    breed: ["Labrador Retriever"],
    color: ["Black"],
    coat_length: null,
    photos: ["https://example.com/max.jpg"],
    status: "available",
    status_change_notes: null,
    spayed: true,
    primary_veterinarian_id: null,
    health: "good",
    special_needs: [],
    temperaments: ["playful"],
    good_with: ["kids", "first_time_owners"],
    bad_with: [],
    description: "Friendly dog",
    adoption_fee: "250",
    custom_id: "DOG-2026-001",
    intake_date: "2026-11-02",
    outcome_date: null,
    hold_until: null,
    tags: [],
    visible_to_adopters: true,
    template_id: "550e8400-e29b-41d4-a716-446655440900",
    adopted_by: null,
    is_sample: false,
    favorite_toy: "Rope",
    created_at: "2026-01-01T00:00:00.000000+00:00",
    updated_at: "2026-01-01T00:00:00.000000+00:00",
    ...overrides,
  };
}

export function makePerson(overrides: Record<string, unknown> = {}): Person {
  return {
    id: PERSON_ID,
    type: "adopter",
    name: "Jane Smith",
    email: "jane@example.com",
    phone: null,
    address: null,
    status: "active",
    status_change_notes: null,
    tags: [],
    created_at: "2026-01-01T00:00:00.000000+00:00",
    updated_at: "2026-01-01T00:00:00.000000+00:00",
    ...overrides,
  } as Person;
}

export function page<T>(items: T[], extra: Record<string, unknown> = {}) {
  return {
    data: items,
    total: items.length,
    limit: 20,
    offset: 0,
    hasMore: false,
    nextCursor: null,
    ...extra,
  };
}

export const MINIMAL_PET_INPUT = {
  name: "Max",
  species: "dog",
  sex: "male",
  age_category: "young",
  status: "available",
} as const;

export function makeField(overrides: Partial<FormField> = {}): FormField {
  return {
    key: "favorite_toy",
    label: "Favorite toy",
    type: "text",
    required: false,
    section: null,
    help_text: null,
    placeholder: null,
    internal: false,
    ...overrides,
  };
}

export function makePetFormBody(overrides: Record<string, unknown> = {}) {
  return {
    workspace: { name: "Demo Rescue" },
    fields: [
      makeField({
        key: "status",
        label: "Status",
        type: "select",
        required: true,
        options: [{ value: "available", label: "Available" }],
      }),
      makeField(),
    ],
    ...overrides,
  };
}
