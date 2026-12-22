import {
  PawPlacerInputError,
  PawPlacerResponseValidationError,
} from "../errors";
import {
  checkListParams,
  checkOptions,
  READ_OPTIONS,
  requireFields,
  requireId,
  requireRecord,
  UUID_PATTERN,
  WRITE_OPTIONS,
} from "../input";
import { buildSearchParams, isRecord, type JsonRecord } from "../internal";
import { paginate } from "../paginate";
import { placementContactErrors } from "../placement";
import { responseMeta } from "../response-meta";
import type { Transport } from "../transport";
import {
  type PaginatedResponse,
  type Pet,
  type PetChanges,
  type PetForm,
  type PetGetOptions,
  type PetInput,
  type PetListParams,
  type PetUpdateOptions,
  PLACEMENT_FIELDS,
  type ReadOptions,
  type WriteOptions,
} from "../types";
import { validatePet, validatePetForm, validatePetPage } from "../validation";

const REQUIRED_PET_FIELDS = [
  "name",
  "species",
  "sex",
  "age_category",
  "status",
] as const;

const NOT_CLEARABLE = ["visible_to_adopters", "template_id"] as const;

const PET_LIST_PARAMS = {
  status: true,
  species: true,
  search: true,
  updatedSince: true,
  publicOnly: true,
  limit: true,
  offset: true,
  cursor: true,
} as const satisfies Record<keyof PetListParams, true>;

const PET_GET_OPTIONS = {
  ...READ_OPTIONS,
  includeInternal: true,
  publicOnly: true,
} as const satisfies Record<keyof PetGetOptions, true>;

const PET_UPDATE_OPTIONS = {
  ...WRITE_OPTIONS,
  expectedUpdatedAt: true,
} as const satisfies Record<keyof PetUpdateOptions, true>;

function requirePublicOnly<T>(result: T, requested: boolean | undefined): T {
  if (requested && !responseMeta(result)?.publicOnly) {
    throw new PawPlacerResponseValidationError(
      "The PawPlacer API didn't apply publicOnly, so the SDK didn't return its response. It may be an older server.",
      { requestId: responseMeta(result)?.requestId },
    );
  }
  return result;
}

function expectedTimestamp(value: unknown): string | undefined {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new PawPlacerInputError(
        "pets.update expectedUpdatedAt must be a valid date.",
      );
    }
    return value.toISOString();
  }
  if (value !== undefined && typeof value !== "string") {
    throw new PawPlacerInputError(
      "pets.update expectedUpdatedAt must be a string or a Date.",
    );
  }
  const timestamp = value?.trim() || undefined;
  if (timestamp && !/^[\x20-\x7e]+$/.test(timestamp)) {
    throw new PawPlacerInputError(
      "pets.update expectedUpdatedAt has a character the X-Expected-Updated-At header can't carry.",
    );
  }
  return timestamp;
}

function checkContacts(pet: JsonRecord, label: string) {
  const contacts = PLACEMENT_FIELDS.filter((key) => isRecord(pet[key]));
  if (contacts.length > 1) {
    throw new PawPlacerInputError(
      `${label} accepts only one placement contact. Choose one of ${contacts.join(", ")}.`,
    );
  }
  for (const key of contacts) {
    const [problem] = Object.entries(placementContactErrors(key, pet[key]));
    if (problem) {
      throw new PawPlacerInputError(`${label}.${key}.${problem.join(" ")}`);
    }
  }
}

export function checkPetInput(input: unknown, label = "Pet"): JsonRecord {
  const pet = requireRecord(input, label);
  requireFields(pet, REQUIRED_PET_FIELDS, label);
  if (
    String(pet.status).trim().toLowerCase() === "adopted" &&
    !isRecord(pet.adopter)
  ) {
    throw new PawPlacerInputError(
      `${label}: send adopter.name and adopter.email or adopter.id for Adopted.`,
    );
  }
  checkContacts(pet, label);
  return pet;
}

function checkPetChanges(input: unknown): JsonRecord {
  const changes = requireRecord(input, "Pet changes");
  const uncleared = NOT_CLEARABLE.filter((field) => changes[field] === null);
  if (uncleared.length) {
    throw new PawPlacerInputError(
      `Pet fields can't be cleared: ${uncleared.join(", ")}.`,
    );
  }
  if (Object.values(changes).every((value) => value === undefined)) {
    throw new PawPlacerInputError(
      "Pet changes must include at least one field.",
    );
  }
  checkContacts(changes, "Pet");
  return changes;
}

/** Pets: list, read, create, update, and the pet form. Reach it as `pawplacer.pets`. */
export class PetsApi {
  constructor(private transport: Transport) {}

  /** One page of pets, newest first. */
  async list(
    params?: PetListParams,
    options?: ReadOptions,
  ): Promise<PaginatedResponse<Pet>> {
    checkListParams(params, PET_LIST_PARAMS, "pets.list", [
      "status",
      "species",
    ]);
    checkOptions(options, READ_OPTIONS, "pets.list");
    const page = await this.transport.request({
      method: "GET",
      path: "/api/pets",
      query: buildSearchParams(params),
      parse: validatePetPage,
      options,
    });
    return requirePublicOnly(page, params?.publicOnly);
  }

  /**
   * Every pet matching `params`, each once, fetching pages by cursor as you
   * iterate, so pets created or changed while it runs can't make it skip or
   * repeat one. `params.limit` is the page size (default 100), not a cap on
   * the total.
   */
  listAll(
    params?: Omit<PetListParams, "offset" | "cursor">,
    options?: ReadOptions,
  ): AsyncGenerator<Pet> {
    checkListParams(params, PET_LIST_PARAMS, "pets.listAll", [
      "status",
      "species",
    ]);
    return paginate("pets.listAll", (page) => this.list(page, options), params);
  }

  /** One pet, by its PawPlacer UUID or your `custom_id`. */
  async get(idOrCustomId: string, options?: PetGetOptions): Promise<Pet> {
    checkOptions(options, PET_GET_OPTIONS, "pets.get");
    const identifier = requireId(idOrCustomId, "Pet");
    const { includeInternal, publicOnly, ...readOptions } = options ?? {};
    const pet = await this.transport.request({
      method: "GET",
      path: `/api/pets/${encodeURIComponent(identifier)}`,
      query: buildSearchParams({
        includeInternal: includeInternal || undefined,
        publicOnly: publicOnly || undefined,
      }),
      parse: validatePet,
      options: readOptions,
    });
    return requirePublicOnly(pet, publicOnly);
  }

  /** Creates a pet and returns it. */
  async create(pet: PetInput, options?: WriteOptions): Promise<Pet> {
    checkOptions(options, WRITE_OPTIONS, "pets.create");
    return this.transport.request({
      method: "POST",
      path: "/api/pets",
      body: checkPetInput(pet),
      parse: validatePet,
      options,
    });
  }

  /**
   * Updates a pet, by its PawPlacer UUID or your `custom_id`, and returns it.
   * The API applies only the keys whose value differs from the pet's, so you
   * can send back a pet you read with one field changed. `null` clears an
   * optional field.
   */
  async update(
    idOrCustomId: string,
    changes: PetChanges,
    options?: PetUpdateOptions,
  ): Promise<Pet> {
    checkOptions(options, PET_UPDATE_OPTIONS, "pets.update");
    const identifier = requireId(idOrCustomId, "Pet");
    const { expectedUpdatedAt, ...writeOptions } = options ?? {};
    const expected = expectedTimestamp(expectedUpdatedAt);
    return this.transport.request({
      method: "PATCH",
      path: `/api/pets/${encodeURIComponent(identifier)}`,
      body: checkPetChanges(changes),
      headers: expected ? { "X-Expected-Updated-At": expected } : undefined,
      parse: validatePet,
      options: writeOptions,
    });
  }

  /**
   * A pet form: the workspace's name and every field, in order, with its
   * key, label, type, whether it's required, and its options. Without an
   * argument it's the default pet form; pass a pet's `template_id` for the
   * form that pet uses.
   */
  async getForm(templateId?: string, options?: ReadOptions): Promise<PetForm> {
    checkOptions(options, READ_OPTIONS, "pets.getForm");
    let query: URLSearchParams | undefined;
    if (templateId !== undefined) {
      const id = requireId(templateId, "pets.getForm template");
      if (!UUID_PATTERN.test(id)) {
        throw new PawPlacerInputError(
          "pets.getForm takes a form's template ID, such as a pet's template_id, not a pet ID.",
        );
      }
      query = new URLSearchParams({ template: id });
    }
    return this.transport.request({
      method: "GET",
      path: "/api/pets/custom-fields",
      query,
      parse: validatePetForm,
      options,
    });
  }
}
