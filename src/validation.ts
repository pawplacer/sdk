import { PawPlacerResponseValidationError } from "./errors";
import { isRecord, type JsonRecord } from "./internal";
import {
  type AdoptionFeeRule,
  type ApplicationFormSettings,
  type Contract,
  FORM_FIELD_TYPES,
  type FormField,
  type FormOption,
  type PaginatedResponse,
  PERSON_STATUSES,
  PERSON_TYPES,
  PET_AGE_CATEGORIES,
  PET_HEALTH,
  PET_SEXES,
  PET_SIZES,
  PET_SPECIES,
  type Person,
  type PersonApplication,
  type PersonCreateResult,
  type PersonForm,
  type Pet,
  type PetForm,
  PLACEMENT_FIELDS,
} from "./types";

const KINDS = {
  string: {
    words: "a string",
    matches: (value: unknown) => typeof value === "string",
  },
  number: {
    words: "a number",
    matches: (value: unknown) =>
      typeof value === "number" && Number.isFinite(value),
  },
  boolean: {
    words: "true or false",
    matches: (value: unknown) => typeof value === "boolean",
  },
  false: { words: "false", matches: (value: unknown) => value === false },
  "string[]": {
    words: "a list of strings",
    matches: (value: unknown) =>
      Array.isArray(value) && value.every((item) => typeof item === "string"),
  },
  object: { words: "an object", matches: isRecord },
  array: { words: "a list", matches: Array.isArray },
};

type Kind = keyof typeof KINDS;

type Choice = {
  values: readonly unknown[];
  optional?: boolean;
  nullable?: boolean;
};

type Rule = `${Kind}${"" | "?"}${"" | "|null"}` | Choice;

function oneOf(
  values: readonly unknown[],
  flags: { optional?: boolean; nullable?: boolean } = {},
): Choice {
  return { values, ...flags };
}

type KnownKeys<T> = T extends unknown
  ? keyof {
      [K in keyof T as string extends K
        ? never
        : number extends K
          ? never
          : K]: true;
    }
  : never;

type Spec<T> = { readonly [K in KnownKeys<T>]-?: Rule };

function fail(message: string, payload: unknown): never {
  throw new PawPlacerResponseValidationError(message, { payload });
}

function expectRecord(value: unknown, context: string): JsonRecord {
  if (!isRecord(value)) fail(`${context} must be an object.`, value);
  return value;
}

function checkRule(
  record: JsonRecord,
  key: string,
  rule: Rule,
  context: string,
): void {
  const value = record[key];
  const path = `${context}.${key}`;
  if (typeof rule !== "string") {
    if (value === undefined && rule.optional) return;
    if (value === null && rule.nullable) return;
    if (rule.values.includes(value)) return;
    fail(`${path} must be one of: ${rule.values.join(", ")}.`, record);
  }
  const nullable = rule.endsWith("|null");
  if (value === undefined && rule.includes("?")) return;
  if (value === null && nullable) return;
  const kind = KINDS[rule.replace("|null", "").replace("?", "") as Kind];
  if (kind.matches(value)) return;
  fail(`${path} must be ${kind.words}${nullable ? " or null" : ""}.`, record);
}

function checkShape<T>(payload: unknown, spec: Spec<T>, context: string): T {
  const record = expectRecord(payload, context);
  for (const [key, rule] of Object.entries<Rule>(spec)) {
    checkRule(record, key, rule, context);
  }
  return record as T;
}

function expectArray(
  record: JsonRecord,
  key: string,
  context: string,
): unknown[] {
  const value = record[key];
  if (!Array.isArray(value)) fail(`${context}.${key} must be a list.`, record);
  return value;
}

const PAGE_SPEC: Spec<PaginatedResponse<unknown>> = {
  data: "array",
  total: "number",
  limit: "number",
  offset: "number",
  hasMore: "boolean",
  nextCursor: "string|null",
};

function checkPage<T>(
  payload: unknown,
  context: string,
  item: (value: unknown, context: string) => T,
): PaginatedResponse<T> {
  const { data, total, limit, offset, hasMore, nextCursor } = checkShape<
    PaginatedResponse<unknown>
  >(payload, PAGE_SPEC, context);
  return {
    data: data.map((value, index) => item(value, `data[${index}]`)),
    total,
    limit,
    offset,
    hasMore,
    nextCursor,
  };
}

const PET_SPEC: Spec<Pet> = {
  id: "string",
  name: "string|null",
  alternative_names: "string?|null",
  species: oneOf(PET_SPECIES, { nullable: true }),
  sex: oneOf(PET_SEXES, { nullable: true }),
  age_category: oneOf(PET_AGE_CATEGORIES, { nullable: true }),
  birthday: "string|null",
  birthday_estimated: "boolean",
  age_years: "number|null",
  age_months: "number|null",
  size: oneOf(PET_SIZES, { optional: true, nullable: true }),
  weight: "string?|null",
  breed: "string[]?",
  color: "string[]?",
  coat_length: "string?|null",
  photos: "string[]?",
  status: "string|null",
  status_change_notes: "string|null",
  spayed: "boolean?|null",
  microchip_id: "string?|null",
  primary_veterinarian_id: "string?|null",
  health: oneOf(PET_HEALTH, { optional: true, nullable: true }),
  special_needs: "string[]?",
  temperaments: "string[]?",
  good_with: "string[]?",
  bad_with: "string[]?",
  good_with_children: "boolean?|null",
  good_with_cats: "boolean?|null",
  good_with_dogs: "boolean?|null",
  housetrained: "boolean?|null",
  shots_current: "boolean?|null",
  declawed: "boolean?|null",
  description: "string?|null",
  adoption_fee: "string?|null",
  custom_id: "string|null",
  intake_date: "string?|null",
  outcome_date: "string?|null",
  hold_until: "string?|null",
  tags: "string[]?",
  visible_to_adopters: "boolean",
  template_id: "string",
  location_found: "string?|null",
  reason_for_surrender: "string?|null",
  adopted_by: "string|null",
  is_sample: "boolean",
  created_at: "string",
  updated_at: "string",
};

export function validatePet(payload: unknown, context = "pet"): Pet {
  return checkShape<Pet>(payload, PET_SPEC, context);
}

export function validatePetPage(payload: unknown): PaginatedResponse<Pet> {
  return checkPage(payload, "pets list response", validatePet);
}

const OPTION_SPEC: Spec<FormOption> = {
  value: "string",
  label: "string",
  settable: "false?",
  person_field: oneOf(PLACEMENT_FIELDS, { optional: true }),
  person_required: "boolean?",
};

function checkFieldOptions(options: unknown, context: string): void {
  if (!Array.isArray(options)) fail(`${context} must be a list.`, options);
  options.forEach((option, index) => {
    checkShape<FormOption>(option, OPTION_SPEC, `${context}[${index}]`);
  });
}

const FORM_FIELD_SPEC: Spec<FormField> = {
  deprecated: "boolean?",
  key: "string",
  label: "string",
  type: oneOf(FORM_FIELD_TYPES),
  required: "boolean",
  options: "array?",
  options_by_species: "object?",
  section: "string|null",
  help_text: "string|null",
  placeholder: "string|null",
  internal: "boolean",
};

function validateFields(response: JsonRecord, context: string): FormField[] {
  return expectArray(response, "fields", context).map((value, index) => {
    const path = `fields[${index}]`;
    const field = checkShape<FormField>(value, FORM_FIELD_SPEC, path);
    if (field.options) checkFieldOptions(field.options, `${path}.options`);
    for (const [species, options] of Object.entries(
      field.options_by_species ?? {},
    )) {
      checkFieldOptions(options, `${path}.options_by_species.${species}`);
    }
    return field;
  });
}

export function validatePetForm(payload: unknown): PetForm {
  const context = "pet form response";
  const response = expectRecord(payload, context);
  return {
    workspace: checkShape<PetForm["workspace"]>(
      response.workspace,
      { name: "string" },
      `${context}.workspace`,
    ),
    fields: validateFields(response, context),
  };
}

const PERSON_SPEC: Spec<Person> = {
  id: "string",
  type: oneOf(PERSON_TYPES),
  name: "string|null",
  email: "string|null",
  phone: "string|null",
  address: "string|null",
  status: oneOf(PERSON_STATUSES),
  status_change_notes: "string|null",
  tags: "string[]",
  capacity: "number?|null",
  skills: "string[]?",
  interests: "string[]?",
  preferred_roles: "string[]?",
  languages: "string[]?",
  created_at: "string",
  updated_at: "string",
};

const PERSON_CREATE_SPEC: Spec<PersonCreateResult> = {
  ...PERSON_SPEC,
  pet_ids: "string[]?",
  application: "object?",
};

const APPLICATION_SPEC: Spec<PersonApplication> = {
  id: "string",
  pet_ids: "string[]",
  submitted_at: "string",
};

function checkPerson<T extends Person>(
  payload: unknown,
  spec: Spec<T>,
  context: string,
): T {
  const person = checkShape<T>(payload, spec, context);
  if (person.type === "foster") {
    checkRule(person, "capacity", "number|null", context);
  }
  return person;
}

export function validatePerson(payload: unknown, context = "person"): Person {
  return checkPerson<Person>(payload, PERSON_SPEC, context);
}

export function validatePersonCreateResult(
  payload: unknown,
): PersonCreateResult {
  const person = checkPerson<PersonCreateResult>(
    payload,
    PERSON_CREATE_SPEC,
    "person",
  );
  if (person.application) {
    checkShape<PersonApplication>(
      person.application,
      APPLICATION_SPEC,
      "person.application",
    );
  }
  return person;
}

export function validatePersonPage(
  payload: unknown,
): PaginatedResponse<Person> {
  return checkPage(payload, "people list response", validatePerson);
}

const APPLICATION_SETTINGS_SPEC: Spec<ApplicationFormSettings> = {
  enabled: "boolean",
  pet_selection_enabled: "boolean",
  max_pets: "number",
  terms_required: "boolean",
  template_id: "string",
};

export function validatePersonForm(payload: unknown): PersonForm {
  const context = "person form response";
  const response = expectRecord(payload, context);
  checkRule(response, "type", oneOf(PERSON_TYPES), context);
  return {
    type: response.type as PersonForm["type"],
    fields: validateFields(response, context),
    ...(response.application !== undefined && {
      application: checkShape<ApplicationFormSettings>(
        response.application,
        APPLICATION_SETTINGS_SPEC,
        `${context}.application`,
      ),
    }),
  };
}

const FEE_VALUES: Record<AdoptionFeeRule["attribute_type"], readonly string[]> =
  {
    age: PET_AGE_CATEGORIES,
    health: PET_HEALTH.filter((health) => health !== "unknown"),
    sex: PET_SEXES,
    size: PET_SIZES,
  };

function validateFeeRule(payload: unknown, context: string): AdoptionFeeRule {
  const rule = expectRecord(payload, context);
  checkRule(rule, "species", oneOf(PET_SPECIES), context);
  checkRule(rule, "attribute_type", oneOf(Object.keys(FEE_VALUES)), context);
  const type = rule.attribute_type as AdoptionFeeRule["attribute_type"];
  checkRule(rule, "attribute_value", oneOf(FEE_VALUES[type]), context);
  checkRule(rule, "adjustment", "number", context);
  return rule as AdoptionFeeRule;
}

export function validateAdoptionFees(payload: unknown): AdoptionFeeRule[] {
  const context = "adoption fees response";
  return expectArray(expectRecord(payload, context), "fees", context).map(
    (fee, index) => validateFeeRule(fee, `fees[${index}]`),
  );
}

const CONTRACT_SPEC: Spec<Contract> = {
  type: oneOf(PERSON_TYPES),
  content: "string",
  updated_at: "string|null",
};

export function validateContract(payload: unknown): Contract {
  return checkShape<Contract>(payload, CONTRACT_SPEC, "contract response");
}
