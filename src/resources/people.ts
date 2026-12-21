import { PawPlacerInputError } from "../errors";
import {
  assertPersonType,
  checkListParams,
  checkOptions,
  isBlank,
  READ_OPTIONS,
  rejectUnknownKeys,
  requireFields,
  requireId,
  requireRecord,
  UUID_PATTERN,
  WRITE_OPTIONS,
} from "../input";
import { buildSearchParams, type JsonRecord } from "../internal";
import { paginate } from "../paginate";
import type { Transport } from "../transport";
import type {
  ApplicationInput,
  DescribedSurrenderPet,
  PaginatedResponse,
  Person,
  PersonCreateResult,
  PersonForm,
  PersonInput,
  PersonListParams,
  PersonType,
  ReadOptions,
  SurrenderPetInput,
  WriteOptions,
} from "../types";
import {
  validatePerson,
  validatePersonCreateResult,
  validatePersonForm,
  validatePersonPage,
} from "../validation";
import { checkPetInput } from "./pets";

type AnyKey<T> = T extends unknown ? keyof T : never;

const PERSON_LIST_PARAMS = {
  type: true,
  status: true,
  search: true,
  updatedSince: true,
  limit: true,
  offset: true,
  cursor: true,
} as const satisfies Record<keyof PersonListParams, true>;

const APPLICATION_FIELDS = {
  pet_ids: true,
  terms_accepted: true,
  template_id: true,
  external_user_id: true,
} as const satisfies Record<keyof ApplicationInput, true>;

const DESCRIBED_PET_FIELDS = {
  name: true,
  species: true,
  breed: true,
  color: true,
  sex: true,
  size: true,
  age_category: true,
  age_years: true,
  age_months: true,
  weight: true,
  spayed: true,
  medical_notes: true,
  behavior_notes: true,
} as const satisfies Record<keyof DescribedSurrenderPet, true>;

const SURRENDER_PET_FIELDS = {
  ...DESCRIBED_PET_FIELDS,
  pet_id: true,
  create: true,
  reason: true,
  urgency: true,
  notes: true,
  custom_data: true,
} as const satisfies Record<AnyKey<SurrenderPetInput>, true>;

function checkApplication(input: unknown, type: PersonType): void {
  const application = requireRecord(input, "Person application");
  rejectUnknownKeys(
    application,
    APPLICATION_FIELDS,
    "person application field",
  );
  if (type !== "adopter" && type !== "foster") {
    throw new PawPlacerInputError(
      'Person application can only be sent when type is "adopter" or "foster".',
    );
  }
  const petIds = application.pet_ids;
  if (
    !Array.isArray(petIds) ||
    petIds.some((id) => typeof id !== "string" || !UUID_PATTERN.test(id))
  ) {
    throw new PawPlacerInputError(
      "Person application pet_ids must be a list of pet UUIDs.",
    );
  }
  if (
    new Set(petIds.map((id: string) => id.toLowerCase())).size !== petIds.length
  ) {
    throw new PawPlacerInputError("Person application pet_ids must be unique.");
  }
}

function checkSurrenderPets(pets: unknown): void {
  if (!Array.isArray(pets) || pets.length === 0) {
    throw new PawPlacerInputError(
      "Surrender pets must be a list of at least one pet.",
    );
  }
  pets.forEach((input, index) => {
    const label = `Surrender pet at index ${index}`;
    const item = requireRecord(input, label);
    rejectUnknownKeys(item, SURRENDER_PET_FIELDS, "surrender pet field");
    const linked = !isBlank(item.pet_id);
    const created = item.create != null;
    const described = Object.keys(DESCRIBED_PET_FIELDS).filter(
      (key) => item[key] != null,
    );
    if (linked && created) {
      throw new PawPlacerInputError(
        `${label} takes pet_id or create, not both.`,
      );
    }
    if ((linked || created) && described.length) {
      throw new PawPlacerInputError(
        `${label} describes the pet (${described.join(", ")}) beside ${linked ? "pet_id" : "create"}. Put the pet's fields inside create, or leave out pet_id to describe a pet for staff to review.`,
      );
    }
    if (created) checkPetInput(item.create, `${label} create`);
    if (!linked && !created && isBlank(item.name) && isBlank(item.species)) {
      throw new PawPlacerInputError(
        `${label} needs pet_id, create, or a name or species to describe the pet.`,
      );
    }
  });
}

function checkPersonInput(input: unknown): JsonRecord {
  const person = requireRecord(input, "Person");
  assertPersonType(person.type, "Person");
  requireFields(person, ["name"], "Person");
  if (person.prescreen !== undefined && typeof person.prescreen !== "boolean")
    throw new PawPlacerInputError("Person prescreen must be a boolean.");
  if (person.prescreen === true) {
    requireFields(person, ["email"], "Prescreen");
    if (
      person.type === "surrender" ||
      person.application != null ||
      (person.status != null && person.status !== "pending")
    ) {
      throw new PawPlacerInputError(
        "A prescreen must be a pending adopter, foster or volunteer without an application.",
      );
    }
  }
  if (person.application != null) {
    if (person.pets != null) {
      throw new PawPlacerInputError(
        "Person application and surrender pets can't be sent together.",
      );
    }
    if (person.tags != null) {
      throw new PawPlacerInputError(
        "Person tags can't be sent with an application.",
      );
    }
    checkApplication(person.application, person.type);
  }
  if (person.pets != null) {
    if (person.type !== "surrender") {
      throw new PawPlacerInputError(
        'Person pets can only be sent when type is "surrender".',
      );
    }
    checkSurrenderPets(person.pets);
  }
  return person;
}

/** Adopters, fosters, surrenders, and volunteers, and their forms. Reach it as `pawplacer.people`. */
export class PeopleApi {
  constructor(private transport: Transport) {}

  /** One page of people, newest first: every type, or the `type`s you pass. */
  async list(
    params?: PersonListParams,
    options?: ReadOptions,
  ): Promise<PaginatedResponse<Person>> {
    checkListParams(params, PERSON_LIST_PARAMS, "people.list", [
      "type",
      "status",
    ]);
    for (const type of [params?.type ?? []].flat()) {
      assertPersonType(type, "people.list");
    }
    checkOptions(options, READ_OPTIONS, "people.list");
    return this.transport.request({
      method: "GET",
      path: "/api/people",
      query: buildSearchParams(params),
      parse: validatePersonPage,
      options,
    });
  }

  /**
   * Every person matching `params`, each once, fetching pages by cursor as
   * you iterate, so people added or changed while it runs can't make it skip
   * or repeat one. `params.limit` is the page size (default 100), not a cap
   * on the total.
   */
  listAll(
    params?: Omit<PersonListParams, "offset" | "cursor">,
    options?: ReadOptions,
  ): AsyncGenerator<Person> {
    checkListParams(params, PERSON_LIST_PARAMS, "people.listAll", [
      "type",
      "status",
    ]);
    return paginate(
      "people.listAll",
      (page) => this.list(page, options),
      params,
    );
  }

  /** One adopter, foster, surrender, or volunteer, by ID. */
  async get(id: string, options?: ReadOptions): Promise<Person> {
    if (typeof options === "string") {
      throw new PawPlacerInputError(
        "people.get takes no type in 3.0: pass only the person's ID.",
      );
    }
    checkOptions(options, READ_OPTIONS, "people.get");
    return this.transport.request({
      method: "GET",
      path: `/api/people/${encodeURIComponent(requireId(id, "Person"))}`,
      parse: validatePerson,
      options,
    });
  }

  /**
   * Creates an adopter, foster, surrender, or volunteer and returns them.
   *
   * - An adopter or foster `application` submits a pending application.
   *   Use `pet_ids: []` for a general application. Pass its own `idempotencyKey` so a
   *   resent submission returns the first application instead of a second.
   * - A surrender's `pets` links existing pets, creates new ones, or
   *   describes pets for staff to review, in the same transaction.
   */
  async create(
    person: PersonInput,
    options?: WriteOptions,
  ): Promise<PersonCreateResult> {
    checkOptions(options, WRITE_OPTIONS, "people.create");
    return this.transport.request({
      method: "POST",
      path: "/api/people",
      body: checkPersonInput(person),
      parse: validatePersonCreateResult,
      options,
    });
  }

  /** The form for one person type, with its fields in order and, for adopters and fosters, its application settings. */
  async getForm(type: PersonType, options?: ReadOptions): Promise<PersonForm> {
    checkOptions(options, READ_OPTIONS, "people.getForm");
    assertPersonType(type, "people.getForm");
    return this.transport.request({
      method: "GET",
      path: "/api/people/custom-fields",
      query: new URLSearchParams({ type }),
      parse: validatePersonForm,
      options,
    });
  }
}
