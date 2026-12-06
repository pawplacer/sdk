import {
  assignDefined,
  buildSearchParams,
  isRecord,
  optionalBoolean,
  optionalNumber,
  optionalRecord,
  optionalString,
  optionalStringArray,
  requireId,
  requireString,
} from "../internal";
import type { RequestManager } from "../request-manager";
import {
  type FormField,
  PERSON_TYPES,
  type Person,
  type PersonApplicationCreateInput,
  type PersonCreateInput,
  type PersonForm,
  type PersonListParams,
  type PersonListResponse,
  type PersonType,
  type SurrenderPetCreateInput,
  type WriteOptions,
} from "../types";
import {
  validatePerson,
  validatePersonCustomFieldsResponse,
  validatePersonListResponse,
} from "../validation";
import { preparePetCreate } from "./pets";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_APPLICATION_PETS = 5;

function assertPersonType(type: unknown): asserts type is PersonType {
  if (!PERSON_TYPES.includes(type as PersonType)) {
    throw new Error(
      `Person type is required. Must be one of: ${PERSON_TYPES.join(", ")}.`,
    );
  }
}

function normalizeApplication(
  application: PersonApplicationCreateInput,
  type: PersonType,
  options: WriteOptions | undefined,
): Record<string, unknown> {
  if (!isRecord(application)) {
    throw new Error("Person application must be an object");
  }
  if (type !== "adopter" && type !== "foster") {
    throw new Error(
      'Person application can only be provided when type is "adopter" or "foster"',
    );
  }
  const petIds = Array.isArray(application.pet_ids)
    ? application.pet_ids.map((id) => (typeof id === "string" ? id.trim().toLowerCase() : ""))
    : null;
  if (!petIds || petIds.some((id) => !UUID_PATTERN.test(id))) {
    throw new Error("Person application pet_ids must be an array of UUIDs");
  }
  if (petIds.length === 0) {
    throw new Error("Person application must include at least one pet_id");
  }
  if (petIds.length > MAX_APPLICATION_PETS) {
    throw new Error(
      `Person application cannot include more than ${MAX_APPLICATION_PETS} pet_ids`,
    );
  }
  if (new Set(petIds).size !== petIds.length) {
    throw new Error("Person application pet_ids must be unique");
  }
  // The API stores applications under a UUID idempotency key.
  const key = options?.idempotencyKey;
  if (key === false) {
    throw new Error("Person applications require an idempotency key");
  }
  if (typeof key === "string" && !UUID_PATTERN.test(key)) {
    throw new Error("Person application idempotencyKey must be a UUID");
  }
  const result: Record<string, unknown> = { pet_ids: petIds };
  assignDefined(result, {
    terms_accepted: optionalBoolean(application.terms_accepted, "Person application", "terms_accepted"),
    template_id: optionalString(
      application.template_id,
      "Person application",
      "template_id",
    ),
    external_user_id: optionalString(
      application.external_user_id,
      "Person application",
      "external_user_id",
    ),
  });
  return result;
}

function normalizeSurrenderPet(
  item: SurrenderPetCreateInput,
  index: number,
): Record<string, unknown> {
  const label = `Surrender pet at index ${index}`;
  if (!isRecord(item)) {
    throw new Error(`${label} must be an object`);
  }
  const link: Record<string, unknown> = {};
  assignDefined(link, {
    pet_id: optionalString(item.pet_id, label, "pet_id"),
    reason: optionalString(item.reason, label, "reason"),
    urgency: optionalString(item.urgency, label, "urgency"),
    notes: optionalString(item.notes, label, "notes"),
    custom_data: optionalRecord(item.custom_data, label, "custom_data"),
  });
  if (!link.pet_id && item.create == null) {
    throw new Error(`${label} must include pet_id or create`);
  }
  if (link.pet_id && item.create != null) {
    throw new Error(`${label} cannot include both pet_id and create`);
  }
  if (item.create != null) link.create = preparePetCreate(item.create);
  return link;
}

export class PeopleApi {
  constructor(private requests: RequestManager) {}

  /** List adopters, fosters, surrenders, or volunteers. `type` is required. */
  async list(params: PersonListParams): Promise<PersonListResponse> {
    assertPersonType(params?.type);
    const searchParams = buildSearchParams(params);
    const response = await this.requests.get("api/people", {
      searchParams,
      cacheKey: `people:list:${searchParams}`,
    });
    return validatePersonListResponse(response);
  }

  /** Iterate every person matching `params`, fetching pages as needed. */
  async *listAll(
    params: Omit<PersonListParams, "offset">,
  ): AsyncGenerator<Person> {
    const limit = params?.limit ?? 100;
    let offset = 0;
    while (true) {
      const page = await this.list({ ...params, limit, offset });
      yield* page.data;
      if (!page.hasMore || page.data.length === 0) return;
      offset += page.data.length;
    }
  }

  /** Fetch a single adopter, foster, surrender, or volunteer by ID. */
  async get(
    id: string,
    type: PersonType,
    options?: { forceRefresh?: boolean },
  ): Promise<Person> {
    const personId = requireId(id, "Person");
    assertPersonType(type);
    const response = await this.requests.get(
      `api/people/${encodeURIComponent(personId)}`,
      {
        searchParams: new URLSearchParams({ type }),
        cacheKey: `people:get:${type}:${personId}`,
        forceRefresh: options?.forceRefresh,
      },
    );
    return validatePerson(response);
  }

  /**
   * Create an adopter, foster, surrender, or volunteer. Sends an idempotency
   * key by default so retries are safe.
   *
   * - `application` (adopter/foster) submits a pending application for 1-5 pets.
   * - `pets` (surrender) links existing pets or creates new ones in the same transaction.
   */
  async create(
    data: PersonCreateInput,
    options?: WriteOptions,
  ): Promise<Person> {
    if (!isRecord(data)) {
      throw new Error("Person create payload must be an object");
    }
    assertPersonType(data.type);
    if (data.application != null && data.pets != null) {
      throw new Error(
        "Person application and surrender pets cannot be provided together",
      );
    }
    if (data.pets != null && data.type !== "surrender") {
      throw new Error(
        'Person pets can only be provided when type is "surrender"',
      );
    }

    if (data.pets != null && (!Array.isArray(data.pets) || data.pets.length === 0)) {
      throw new Error("Surrender pets must be a non-empty array");
    }
    const json: Record<string, unknown> = {
      type: data.type,
      name: requireString(data.name, "Person", "name"),
    };
    assignDefined(json, {
      email: optionalString(data.email, "Person", "email"),
      phone: optionalString(data.phone, "Person", "phone"),
      address: optionalString(data.address, "Person", "address"),
      status: optionalString(data.status, "Person", "status"),
      custom_field_data: optionalRecord(
        data.custom_field_data,
        "Person",
        "custom_field_data",
      ),
      capacity: optionalNumber(data.capacity, "Person", "capacity"),
      skills: optionalStringArray(data.skills, "Person", "skills"),
      interests: optionalStringArray(data.interests, "Person", "interests"),
      preferred_roles: optionalStringArray(
        data.preferred_roles,
        "Person",
        "preferred_roles",
      ),
      languages: optionalStringArray(data.languages, "Person", "languages"),
      application:
        data.application != null
          ? normalizeApplication(data.application, data.type, options)
          : undefined,
      pets: data.pets?.map(normalizeSurrenderPet),
    });

    const person = validatePerson(
      await this.requests.post("api/people", {
        json,
        ...options,
      }),
    );
    this.requests.invalidate("people:list:");
    if (data.pets?.some((item) => item.create != null)) {
      this.requests.invalidate("pets:list:");
    }
    return person;
  }

  async getFields(type: PersonType): Promise<FormField[]> {
    return (await this.getForm(type)).fields;
  }

  async getForm(type: PersonType, options?: { forceRefresh?: boolean }): Promise<PersonForm> {
    assertPersonType(type);
    const response = await this.requests.get("api/people/custom-fields", {
      searchParams: new URLSearchParams({ type }),
      cacheKey: `people:custom-fields:${type}`,
      forceRefresh: options?.forceRefresh,
    });
    const { custom_fields: fields, ...form } = validatePersonCustomFieldsResponse(response);
    return { fields, ...form };
  }

  /** @deprecated Use getFields(). */
  async getCustomFields(type: PersonType): Promise<FormField[]> {
    return this.getFields(type);
  }
}
