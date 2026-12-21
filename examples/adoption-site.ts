import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

import {
  type FormField,
  label,
  PawPlacerApiError,
  PawPlacerClient,
  PawPlacerError,
  PawPlacerInputError,
  type Pet,
  PET_LISTING_FIELDS,
} from "pawplacer-sdk";

const PAGE_SIZE = 12;
const MAX_PAGE = 500;
const LISTING_TTL_MS = 60 * 1000;
const FORM_REFRESH_MS = 15 * 60 * 1000;
const MAX_BODY_BYTES = 64 * 1024;
const FACTS = [
  "species",
  "breed",
  "age_category",
  "sex",
  "size",
  ...PET_LISTING_FIELDS,
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const pawplacer = new PawPlacerClient();

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function loadForms() {
  const [pet, adopter, terms] = await Promise.all([
    pawplacer.pets.getForm(),
    pawplacer.people.getForm("adopter"),
    pawplacer.contracts.get("adopter"),
  ]);
  return { pet, adopter, terms };
}

let forms = await loadForms();
setInterval(() => {
  loadForms().then(
    (fresh) => {
      forms = fresh;
    },
    (error: unknown) => {
      console.error("Couldn't refresh the PawPlacer forms:", error);
    },
  );
}, FORM_REFRESH_MS).unref();

function describePet(pet: Pet) {
  return {
    id: pet.id,
    name: pet.name ?? "Name coming soon",
    photo: pet.photos?.[0] ?? null,
    fee: pet.adoption_fee ?? null,
    facts: forms.pet.fields
      .filter((field) => FACTS.includes(field.key))
      .map((field) => ({
        label: field.label,
        value: label(forms.pet, field.key, pet[field.key]),
      }))
      .filter((fact) => fact.value !== null),
  };
}

function pageNumber(url: URL): number {
  const page = Number(url.searchParams.get("page") ?? "1");
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) {
    throw new HttpError(
      400,
      `page must be a whole number from 1 to ${MAX_PAGE}.`,
    );
  }
  return page;
}

async function listPage(page: number) {
  const { data, total, hasMore } = await pawplacer.pets.list({
    publicOnly: true,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  });
  return { pets: data.map(describePet), total, hasMore };
}

const listings = new Map<
  number,
  { expires: number; body: ReturnType<typeof listPage> }
>();

function listPets(url: URL) {
  const page = pageNumber(url);
  const cached = listings.get(page);
  if (cached && cached.expires > Date.now()) return cached.body;
  const body = listPage(page);
  listings.set(page, { expires: Date.now() + LISTING_TTL_MS, body });
  body.catch(() => listings.delete(page));
  return body;
}

async function showPet(petId: string) {
  const pet = await pawplacer.pets.get(petId, { publicOnly: true });
  return {
    ...describePet(pet),
    photos: pet.photos ?? [],
    description: pet.description ?? "",
  };
}

const ASKED_SEPARATELY = new Set(["name", "email", "tags"]);

function askable(field: FormField): boolean {
  return !field.internal && !ASKED_SEPARATELY.has(field.key);
}

function applicationSettings() {
  const settings = forms.adopter.application;
  if (!settings?.enabled) {
    throw new HttpError(503, "Applications are closed right now.");
  }
  return {
    ...settings,
    maxPets: settings.pet_selection_enabled ? settings.max_pets : 0,
  };
}

function applicationForm() {
  const settings = applicationSettings();
  return {
    questions: forms.adopter.fields
      .filter(askable)
      .map(({ key, label, type, required, options, help_text }) => ({
        key,
        label,
        type,
        required,
        options: options ?? [],
        help: help_text,
      })),
    maxPets: settings.maxPets,
    terms: settings.terms_required ? forms.terms.content : null,
  };
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, "The application is too large.");
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Send the application as JSON.");
  }
}

function petIds(value: unknown, max: number): string[] {
  if (
    !Array.isArray(value) ||
    !value.every((id): id is string => typeof id === "string" && UUID.test(id))
  ) {
    throw new HttpError(400, "Send petIds as a list of pet IDs.");
  }
  if (value.length > max) {
    throw new HttpError(
      400,
      max
        ? `Choose up to ${max} pets.`
        : "This form only accepts general applications.",
    );
  }
  return value;
}

function readAnswers(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new HttpError(400, "answers must be an object.");
  }
  const answers = value as Record<string, unknown>;
  const questions = forms.adopter.fields.filter(askable);
  const keys = new Set(questions.map((field) => field.key));
  const unknown = Object.keys(answers).filter((key) => !keys.has(key));
  if (unknown.length) {
    throw new HttpError(400, `Unknown answers: ${unknown.join(", ")}.`);
  }
  const missing = questions
    .filter((field) => field.required)
    .filter(({ key }) => answers[key] == null || answers[key] === "")
    .map((field) => field.label);
  if (missing.length) {
    throw new HttpError(
      400,
      `Answer every required question: ${missing.join(", ")}.`,
    );
  }
  return answers;
}

function text(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `${key} is required.`);
  }
  return value.trim();
}

function readApplication(input: unknown) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new HttpError(400, "Send the application as a JSON object.");
  }
  const body = input as Record<string, unknown>;
  const settings = applicationSettings();
  const submissionId = text(body, "submissionId");
  const email = text(body, "email");
  if (!email.includes("@")) throw new HttpError(400, "email isn't valid.");
  const termsAccepted = body.termsAccepted === true;
  if (settings.terms_required && !termsAccepted) {
    throw new HttpError(400, "Accept the adoption terms to apply.");
  }
  return {
    submissionId,
    person: {
      ...readAnswers(body.answers ?? {}),
      type: "adopter" as const,
      name: text(body, "name"),
      email,
      application: {
        pet_ids: petIds(body.petIds, settings.maxPets),
        template_id: settings.template_id,
        terms_accepted: termsAccepted,
      },
    },
  };
}

async function apply(request: IncomingMessage) {
  const { submissionId, person } = readApplication(await readJson(request));
  const adopter = await pawplacer.people.create(person, {
    idempotencyKey: submissionId,
  });
  return { applicationId: adopter.application?.id ?? null };
}

type Failure = { status: number; message: string; retryAfter?: number };

function failure(error: unknown): Failure {
  if (error instanceof HttpError) {
    return { status: error.status, message: error.message };
  }
  if (error instanceof PawPlacerInputError) {
    return { status: 400, message: error.message };
  }
  if (!(error instanceof PawPlacerError)) {
    return { status: 500, message: "Something went wrong." };
  }
  switch (error.code) {
    case "pet_not_found":
      return { status: 404, message: "That pet isn't available." };
    case "invalid_input":
    case "validation_failed":
      return { status: 400, message: error.message };
    case "invalid_pets":
      return {
        status: 409,
        message: "One of those pets isn't available anymore.",
      };
    case "form_changed":
      return {
        status: 409,
        message: "The application form changed. Reload it and try again.",
      };
    case "idempotency_conflict":
      return {
        status: 409,
        message:
          "This application was already sent with other answers. Reload the form to start a new one.",
      };
    case "form_unavailable":
    case "insufficient_scope":
      return { status: 503, message: "Applications are closed right now." };
    case "rate_limited": {
      const waitMs =
        error instanceof PawPlacerApiError ? error.retryAfterMs : undefined;
      return {
        status: 503,
        message: "We're busy. Try again in a minute.",
        retryAfter: Math.ceil((waitMs ?? 60_000) / 1000),
      };
    }
    default:
      return {
        status: 502,
        message: "PawPlacer couldn't answer. Try again soon.",
      };
  }
}

function send(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  response.writeHead(status, {
    "content-type": "application/json",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

async function route(request: IncomingMessage, url: URL) {
  const petId = /^\/pets\/([^/]+)$/.exec(url.pathname)?.[1];
  if (request.method === "GET" && url.pathname === "/pets") {
    return [200, await listPets(url)] as const;
  }
  if (request.method === "GET" && petId) {
    return [200, await showPet(decodeURIComponent(petId))] as const;
  }
  if (request.method === "GET" && url.pathname === "/application-form") {
    return [200, applicationForm()] as const;
  }
  if (request.method === "POST" && url.pathname === "/applications") {
    return [201, await apply(request)] as const;
  }
  return [404, { error: "Not found." }] as const;
}

export const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", "http://localhost");
    const [status, body] = await route(request, url);
    send(response, status, body);
  } catch (error) {
    const { status, message, retryAfter } = failure(error);
    if (status >= 500) console.error("Adoption site error:", error);
    send(
      response,
      status,
      { error: message },
      retryAfter ? { "retry-after": String(retryAfter) } : {},
    );
  }
});

server.listen(Number(process.env.PORT ?? 3000));
