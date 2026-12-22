export interface PawPlacerConfig {
  /** Defaults to `process.env.PAWPLACER_API_KEY`. */
  apiKey?: string;
  /**
   * Defaults to `process.env.PAWPLACER_API_URL`, then
   * `https://www.pawplacer.com`. Must be https, apart from `localhost`,
   * `127.0.0.1`, and `[::1]`.
   */
  apiUrl?: string;
  /**
   * Milliseconds a call may take: every attempt, the waits between them, and
   * reading the response. Defaults to 30000. A call's own `timeout` overrides it.
   */
  timeout?: number;
  /**
   * Retries after a timeout, a network error, or a 408, 429, 500, 502, 503,
   * or 504, within the call's `timeout`. Every call is safe to retry: writes
   * send an idempotency key. Defaults to 2.
   */
  maxRetries?: number;
  /** The `fetch` to send requests with, such as one that goes through a proxy. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /**
   * Logs each request's method and path and each retry: `true` uses
   * `console.debug`, a function receives the log arguments. Search text is
   * left out of the logs.
   */
  debug?: boolean | ((...args: unknown[]) => void);
}

/**
 * The `code` of a `PawPlacerError`: the API's error code, `http_<status>`
 * when the API sent none, or one of the SDK's own codes.
 */
export type PawPlacerErrorCode =
  | "aborted"
  | "api_key_required"
  | "bad_request"
  | "browser_not_allowed"
  | "form_changed"
  | "form_not_found"
  | "form_unavailable"
  | "idempotency_conflict"
  | "insufficient_scope"
  | "internal_error"
  | "invalid_api_key"
  | "invalid_api_url"
  | "invalid_input"
  | "invalid_pets"
  | "invalid_precondition"
  | "invalid_response"
  | "malformed_json"
  | "method_not_allowed"
  | "network_error"
  | "not_found"
  | "payload_too_large"
  | "person_not_found"
  | "pet_adoption_flow_required"
  | "pet_not_found"
  | "rate_limited"
  | "sample_workspace_unavailable"
  | "stale_update"
  | "timeout"
  | "unsupported_content_type"
  | "unsupported_precondition"
  | "validation_failed"
  | `http_${number}`
  | (string & {});

/** One field the API refused, from a `PawPlacerApiError`'s `details`. */
export interface ApiErrorDetail {
  /** The record key, such as `name` or `pets[0].create.species`. */
  field: string;
  /** Why it was refused, such as `is required`. */
  error: string;
}

/** One page of a list. */
export interface PaginatedResponse<T> {
  data: T[];
  /** Matching records across every page. */
  total: number;
  limit: number;
  offset: number;
  /** True when another page follows. */
  hasMore: boolean;
  /** Pass as `cursor` to get the next page; `null` on the last page. */
  nextCursor: string | null;
}

export interface ReadOptions {
  /** Cancels the call. A cancelled call rejects with a `PawPlacerError` whose `code` is `aborted`. */
  signal?: AbortSignal;
  /** Milliseconds this call may take, retries included. Defaults to the client's `timeout`. */
  timeout?: number;
}

export interface PetGetOptions extends ReadOptions {
  /** Includes internal-only fields. Needs a key with **Read internal pet fields**. */
  includeInternal?: boolean;
  /** Answers 404 `pet_not_found` unless your adoption pages list the pet: a public status, Visible to adopters on, and not sample data. */
  publicOnly?: boolean;
}

export interface WriteOptions extends ReadOptions {
  /**
   * Sent as the `Idempotency-Key` header. Defaults to a new random UUID per
   * call, which the SDK's retries reuse. Pass your own only for one
   * submission that may be sent again, such as a website application's
   * submission ID: the API keeps keys for 24 hours and returns the first
   * result instead of saving twice. Any string works: one with characters
   * outside printable ASCII is sent percent-encoded as UTF-8, the same way
   * every time. The same key with a different payload answers 409
   * `idempotency_conflict`.
   */
  idempotencyKey?: string;
}

export interface PetUpdateOptions extends WriteOptions {
  /**
   * The pet's `updated_at` from your last read. The update is saved only if
   * the pet hasn't changed since; otherwise it throws `PawPlacerStaleUpdateError`.
   */
  expectedUpdatedAt?: string | Date;
}

export const PET_SPECIES = [
  "dog",
  "cat",
  "rabbit",
  "horse",
  "small_furry",
  "bird",
  "barnyard",
  "reptile",
  "scales_fins_other",
  "invertebrate",
] as const;
export type PetSpecies = (typeof PET_SPECIES)[number];
export const PET_SEXES = ["male", "female", "unknown"] as const;
export type PetSex = (typeof PET_SEXES)[number];
export const PET_SIZES = [
  "x_small",
  "small",
  "medium",
  "large",
  "x_large",
] as const;
export type PetSize = (typeof PET_SIZES)[number];
export const PET_AGE_CATEGORIES = ["baby", "young", "adult", "senior"] as const;
export type PetAgeCategory = (typeof PET_AGE_CATEGORIES)[number];
export const PET_HEALTH = ["unknown", "poor", "good", "great"] as const;
export type PetHealth = (typeof PET_HEALTH)[number];
/** Built-in temperaments. A pet can also hold one your staff added, as its own text. */
export const PET_TEMPERAMENTS = [
  "affectionate",
  "aggressive",
  "confident",
  "cuddly",
  "curious",
  "docile",
  "energetic",
  "fearful",
  "foodMotivated",
  "gentle",
  "independent",
  "loyal",
  "mischievous",
  "moody",
  "playful",
  "protective",
  "quiet",
  "resilient",
  "rough",
  "shy",
  "smart",
  "social",
  "stubborn",
  "vocal",
] as const;
export type PetTemperament = (typeof PET_TEMPERAMENTS)[number];

export const PET_LISTING_ANSWERS = [true, false, null] as const;
export type PetListingAnswer = (typeof PET_LISTING_ANSWERS)[number];
export type PetListingInput =
  | PetListingAnswer
  | "yes"
  | "no"
  | "unknown"
  | "true"
  | "false"
  | "null";
export const PET_LISTING_FIELDS = [
  "good_with_children",
  "good_with_cats",
  "good_with_dogs",
  "housetrained",
  "shots_current",
  "declawed",
] as const;
export type PetListingField = (typeof PET_LISTING_FIELDS)[number];
type PetListingAnswers<T = PetListingAnswer> = Partial<
  Record<PetListingField, T>
>;

/** Built-in `good_with` and `bad_with` values. Options your staff added keep their own text as the value. */
export const PET_COMPATIBILITIES = [
  "active_lifestyle",
  "cats",
  "disabled_mental",
  "disabled_physical",
  "dogs",
  "families",
  "first_time_owners",
  "frequent_travelers",
  "house_trained",
  "kids",
  "other_pets",
  "outdoors_living",
  "sedentary_lifestyle",
  "seniors",
  "small_apartments",
] as const;
export type PetCompatibility = (typeof PET_COMPATIBILITIES)[number];
/**
 * A pet status key. These are the default statuses; workspaces add their own
 * (`custom_…`). The status field's `options` in `pets.getForm()` list every
 * status, and mark the ones a write can't set `settable: false`.
 */
export type PetStatus =
  | "intake"
  | "stray"
  | "available"
  | "fostered"
  | "hold"
  | "medical_treatment"
  | "adopted"
  | "deceased"
  | "euthanized"
  | "transferred"
  | "returned_to_owner"
  | "archived"
  | "other"
  | (string & {});

/**
 * A pet. Every field is one key in one shape, and workspace fields are plain
 * keys too. Keys for fields the pet's form hides are absent, and so are
 * internal-only fields unless you read with `includeInternal`.
 */
export interface Pet extends PetListingAnswers {
  id: string;
  /** `null` only on records saved before a name was required. */
  name: string | null;
  alternative_names?: string | null;
  /** `null` only on records saved before species was required. */
  species: PetSpecies | null;
  /** `null` only on records saved before sex was required. */
  sex: PetSex | null;
  /** Worked out from `birthday` when the pet has one. `null` only on records saved before it was required. */
  age_category: PetAgeCategory | null;
  /** `YYYY-MM-DD`, exact or estimated. */
  birthday: string | null;
  /** True when `birthday` was worked out from an age. Read-only. */
  birthday_estimated: boolean;
  /** Whole years from `birthday`. Writing it sets an estimated birthday. */
  age_years: number | null;
  /** Months past the whole years. Writing it sets an estimated birthday. */
  age_months: number | null;
  size?: PetSize | null;
  /** Text such as `45lbs`. */
  weight?: string | null;
  breed?: string[];
  color?: string[];
  coat_length?: string | null;
  /** Photo and video URLs. The first is the main photo. */
  photos?: string[];
  /** `null` only on records saved before a status was required. */
  status: PetStatus | null;
  /** The latest status note. */
  status_change_notes: string | null;
  spayed?: boolean | null;
  /** Internal-only. */
  microchip_id?: string | null;
  /** One of the vet field's `options` in `pets.getForm()`; the option's label is the vet's name. */
  primary_veterinarian_id?: string | null;
  health?: PetHealth | null;
  special_needs?: string[];
  temperaments?: (PetTemperament | (string & {}))[];
  /** @deprecated Use individual listing fields for standard answers. */
  good_with?: (PetCompatibility | (string & {}))[];
  /** @deprecated Use individual listing fields for standard answers. */
  bad_with?: (PetCompatibility | (string & {}))[];
  description?: string | null;
  /** The fee to show: the pet's own fee, or the fee from your adoption fee rules when it has none. */
  adoption_fee?: string | null;
  /** Your own ID for the pet. `pets.get` and `pets.update` take it in place of the UUID. */
  custom_id: string | null;
  /** `YYYY-MM-DD`. */
  intake_date?: string | null;
  /** `YYYY-MM-DD`. For an adopted pet, the adoption date. */
  outcome_date?: string | null;
  /** `YYYY-MM-DD`. The date a hold ends, while the status is Hold or Stray. */
  hold_until?: string | null;
  /** Tag labels, from the tags field's `options` in `pets.getForm()`. */
  tags?: string[];
  /** Whether adopters can see the pet while its status is public. */
  visible_to_adopters: boolean;
  /** The pet's form: `pets.getForm(pet.template_id)` returns it. Write another form's ID to switch forms. */
  template_id: string;
  /** Internal-only. */
  location_found?: string | null;
  /** Internal-only. */
  reason_for_surrender?: string | null;
  /** The adopter's name. Read-only. */
  adopted_by: string | null;
  /** True for PawPlacer's sample pets. Read-only. */
  is_sample: boolean;
  created_at: string;
  updated_at: string;
  /** Workspace fields, by the key `pets.getForm()` gives them. */
  [field: string]: unknown;
}

/**
 * A pet to create. `name`, `species`, `sex`, `age_category`, and `status` are
 * always required, plus every field the pet form marks `required`. Read-only
 * keys are ignored and `null` leaves a field out.
 */
export interface PetInput extends PetListingAnswers<PetListingInput> {
  name: string;
  alternative_names?: string | null;
  species: PetSpecies;
  sex: PetSex;
  age_category: PetAgeCategory;
  /** `YYYY-MM-DD`. When a write includes it, `age_years` and `age_months` are ignored. */
  birthday?: string | null;
  /** Sets an estimated birthday, unless the write includes `birthday`. */
  age_years?: number | null;
  /** Sets an estimated birthday, unless the write includes `birthday`. */
  age_months?: number | null;
  size?: PetSize | null;
  /** Text such as `45lbs`. */
  weight?: string | null;
  breed?: readonly string[] | null;
  color?: readonly string[] | null;
  coat_length?: string | null;
  /** Photo and video URLs. The first is the main photo. */
  photos?: readonly string[] | null;
  /** A status key. Entering Adopted requires an adopter. */
  status: PetStatus;
  adopter?: AdoptionContact | WorkspaceAnswer;
  foster?: FosterContact | WorkspaceAnswer;
  foster_start_date?: WorkspaceAnswer;
  reclaim_owner?: ReclaimContact | WorkspaceAnswer;
  /** Saved only with a status change in the same update. Refused on create. */
  status_change_notes?: string | null;
  /** Left out on create, it stays `null` (unknown). */
  spayed?: boolean | null;
  microchip_id?: string | null;
  primary_veterinarian_id?: string | null;
  health?: PetHealth | null;
  special_needs?: readonly string[] | null;
  temperaments?: readonly (PetTemperament | (string & {}))[] | null;
  /** @deprecated Use individual listing fields for standard answers. */
  good_with?: readonly (PetCompatibility | (string & {}))[] | null;
  /** @deprecated Use individual listing fields for standard answers. */
  bad_with?: readonly (PetCompatibility | (string & {}))[] | null;
  description?: string | null;
  /** The pet's own fee. `null` lets your adoption fee rules apply. */
  adoption_fee?: string | number | null;
  /** Unique in the workspace. With Pet ID automation on, `null` assigns a new ID. */
  custom_id?: string | null;
  intake_date?: string | null;
  outcome_date?: string | null;
  /** Only while the status is Hold or Stray: send that status in the same request when you change it. */
  hold_until?: string | null;
  /** Tag labels, from the tags field's `options` in `pets.getForm()`. */
  tags?: readonly string[] | null;
  /** Only matters if your workspace hides individual pets, where new pets start hidden. */
  visible_to_adopters?: boolean;
  template_id?: string;
  location_found?: string | null;
  reason_for_surrender?: string | null;
  /** Workspace fields, by the key `pets.getForm()` gives them. */
  [field: string]: unknown;
}

type CorePetKey = "name" | "species" | "sex" | "age_category" | "status";

/**
 * Changes to a pet. The API applies only keys whose value differs from the
 * pet's, so sending back a `Pet` you read with one field changed changes just
 * that field. `null` clears an optional field; it can't clear `name`,
 * `species`, `sex`, `age_category`, or `status` once they have a value.
 */
export type PetChanges = {
  [K in keyof PetInput]?: K extends CorePetKey
    ? PetInput[K] | null
    : PetInput[K];
};

export interface PetListParams {
  /** Status keys, e.g. `"available"` or `["available", "hold"]`. Matches any. */
  status?: PetStatus | readonly PetStatus[];
  /** Matches any of the species given. */
  species?: PetSpecies | readonly PetSpecies[];
  /** Matches name, breed, and description. */
  search?: string;
  /** Only pets updated since then: a `Date` or an ISO-8601 string. */
  updatedSince?: string | Date;
  /**
   * Only pets your adoption pages list: a public status, Visible to adopters
   * on, and not sample data. Totals count only those. It filters pets, not
   * fields: show only the fields you mean to publish.
   */
  publicOnly?: boolean;
  /** 1-100. Defaults to 20. */
  limit?: number;
  /** Skips this many pets, for page numbers. Not with `cursor`. */
  offset?: number;
  /** The `nextCursor` of the page before. Not with `offset`. */
  cursor?: string;
}

export const PERSON_TYPES = [
  "adopter",
  "foster",
  "surrender",
  "volunteer",
] as const;
export type PersonType = (typeof PERSON_TYPES)[number];
export const PERSON_STATUSES = [
  "pending",
  "active",
  "training",
  "inactive",
  "denied",
  "suspended",
  "blocked",
] as const;
export type PersonStatus = (typeof PERSON_STATUSES)[number];
/** The statuses a new adopter can start with. Other types can also start `training` or `suspended`. */
export type AdopterCreateStatus = Exclude<
  PersonStatus,
  "training" | "suspended"
>;

interface PersonFields {
  id: string;
  /** `null` only on records saved without a name. */
  name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: PersonStatus;
  status_change_notes: string | null;
  /** Tag labels, from the tags field's `options` in `people.getForm(type)`. */
  tags: string[];
  created_at: string;
  updated_at: string;
  /** Workspace fields, by the key `people.getForm(type)` gives them. */
  [field: string]: unknown;
}

/**
 * An adopter, foster, surrender, or volunteer. Check `type` to reach the
 * fields only one type has. Workspace fields that type's form hides are
 * absent, and so are internal-only ones.
 */
export type Person =
  | (PersonFields & { type: "adopter" })
  | (PersonFields & { type: "foster"; capacity: number | null })
  | (PersonFields & { type: "surrender" })
  | (PersonFields & {
      type: "volunteer";
      skills?: string[];
      interests?: string[];
      preferred_roles?: string[];
      languages?: string[];
    });

/** What `people.create` returns: the new person, plus what the request created with them. */
export type PersonCreateResult = Person & {
  /** For a surrender sent with `pets`: the linked pets, in the order sent. */
  pet_ids?: string[];
  /** For an adopter or foster sent with an `application`. */
  application?: PersonApplication;
};

export interface PersonApplication {
  id: string;
  pet_ids: string[];
  submitted_at: string;
}

export interface ApplicationInput {
  /** Use `[]` for a general application or up to `max_pets` distinct PawPlacer pet UUIDs. */
  pet_ids: readonly string[];
  /** Required when the form's `terms_required` is true: send true once the applicant accepts the terms. */
  terms_accepted?: boolean;
  /** The `template_id` of the form you showed, from `people.getForm(type).application`. A changed form answers 409 `form_changed`. */
  template_id?: string;
  /** Your own user ID for the applicant. */
  external_user_id?: string;
}

export const SURRENDER_URGENCIES = ["low", "normal", "high", "urgent"] as const;
export type SurrenderUrgency = (typeof SURRENDER_URGENCIES)[number];

interface SurrenderPetDetails {
  reason?: string | null;
  urgency?: SurrenderUrgency;
  notes?: string | null;
  custom_data?: Record<string, unknown>;
}

/**
 * A pet a surrender describes, for staff to review. No pet is created until
 * staff accept it. Needs a `name` or `species`.
 */
export interface DescribedSurrenderPet {
  name?: string | null;
  species?: PetSpecies | null;
  breed?: readonly string[] | null;
  color?: readonly string[] | null;
  sex?: PetSex | null;
  size?: PetSize | null;
  age_category?: PetAgeCategory | null;
  age_years?: number | null;
  age_months?: number | null;
  weight?: string | null;
  spayed?: boolean | null;
  medical_notes?: string | null;
  behavior_notes?: string | null;
}

type NoPetFields = { [K in keyof DescribedSurrenderPet]?: never };

/**
 * One pet of a surrender: link an existing pet with `pet_id`, create one
 * with `create`, or describe one for staff to review.
 */
export type SurrenderPetInput =
  | (SurrenderPetDetails & NoPetFields & { pet_id: string; create?: never })
  | (SurrenderPetDetails & NoPetFields & { create: PetInput; pet_id?: never })
  | (SurrenderPetDetails &
      DescribedSurrenderPet & { pet_id?: never; create?: never });

type WorkspaceAnswer = string | number | boolean | readonly string[] | null;

type ExistingContact = {
  id: string;
  name?: never;
  email?: never;
  phone?: never;
};

type ContactFields = {
  id?: never;
  application?: never;
  pets?: never;
  surrender_pet_items?: never;
  pet_ids?: never;
};

export type AdoptionContact =
  | (ExistingContact & { type?: "adopter" })
  | (PersonInputFields &
      ContactFields & {
        type?: "adopter";
        email: string;
        status?: "active" | "pending";
      });

export type FosterContact =
  | (ExistingContact & { type?: "foster" })
  | (PersonInputFields &
      ContactFields & {
        type?: "foster";
        capacity?: number | null;
        status?: "active" | "training";
      });

export type ReclaimContact =
  | (ExistingContact & { type?: PersonType | "owner" | "donor" })
  | {
      type?: "owner";
      name: string;
      email?: string | null;
      phone?: string | null;
      id?: never;
    }
  | (PersonInput & ContactFields);

interface PersonInputFields {
  name: string;
  /** Every default person form requires it. */
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  status_change_notes?: string | null;
  /** Tag labels, from the tags field's `options` in `people.getForm(type)`. Not with an `application`. */
  tags?: readonly string[] | null;
  /** Workspace fields, by the key `people.getForm(type)` gives them. */
  [field: string]: unknown;
}

/**
 * A person to create: `type`, `name`, and every field the type's form marks
 * `required` (every default form requires `email`). `type` decides which
 * fields apply: an `application` only for adopters and fosters, `pets` only
 * for surrenders. `status` defaults to `pending`.
 */
export type PersonInput =
  | (PersonInputFields & {
      type: "adopter";
      prescreen?: boolean;
      status?: AdopterCreateStatus;
      application?: ApplicationInput;
      pets?: never;
    })
  | (PersonInputFields & {
      type: "foster";
      prescreen?: boolean;
      status?: PersonStatus;
      capacity?: number | null;
      application?: ApplicationInput;
      pets?: never;
    })
  | (PersonInputFields & {
      type: "surrender";
      prescreen?: never;
      status?: PersonStatus;
      /** Existing or new pets, saved in the same transaction as the surrender. */
      pets?: readonly SurrenderPetInput[];
      application?: never;
    })
  | (PersonInputFields & {
      type: "volunteer";
      prescreen?: boolean;
      status?: PersonStatus;
      skills?: readonly string[] | null;
      interests?: readonly string[] | null;
      preferred_roles?: readonly string[] | null;
      languages?: readonly string[] | null;
      application?: never;
      pets?: never;
    });

export interface PersonListParams {
  /** One type or several. Defaults to every type. */
  type?: PersonType | readonly PersonType[];
  /** Matches any of the statuses given. */
  status?: PersonStatus | readonly PersonStatus[];
  /** Free-text search. */
  search?: string;
  /** Only people updated since then: a `Date` or an ISO-8601 string. */
  updatedSince?: string | Date;
  /** 1-100. Defaults to 20. */
  limit?: number;
  /** Skips this many people, for page numbers. Not with `cursor`. */
  offset?: number;
  /** The `nextCursor` of the page before. Not with `offset`. */
  cursor?: string;
}

export const PLACEMENT_FIELDS = ["adopter", "foster", "reclaim_owner"] as const;
export type PlacementField = (typeof PLACEMENT_FIELDS)[number];

export interface FormOption {
  /** The value a record holds and a write sends. */
  value: string;
  label: string;
  /** `false` for a status a write can't set. Absent otherwise. */
  settable?: false;
  person_field?: PlacementField;
  person_required?: boolean;
}

export const FORM_FIELD_TYPES = [
  "text",
  "long_text",
  "number",
  "boolean",
  "date",
  "select",
  "multi_select",
  "email",
  "phone",
  "url",
  "photos",
] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

/** One field of a form. Fields come in display order; hidden fields aren't listed. */
export interface FormField {
  deprecated?: boolean;
  /** The record key. */
  key: string;
  label: string;
  type: FormFieldType;
  /** Required on create. */
  required: boolean;
  /** The choices of a `select` or `multi_select` field. */
  options?: FormOption[];
  /** For `breed`, `color`, and `coat_length`: the choices for each species. */
  options_by_species?: Partial<Record<PetSpecies, FormOption[]>>;
  section: string | null;
  help_text: string | null;
  placeholder: string | null;
  /** Staff-only: on a pet, read only with `includeInternal`. Leave it off public pages. */
  internal: boolean;
}

export interface Form {
  fields: FormField[];
}

export interface PetForm extends Form {
  workspace: { name: string };
}

export interface ApplicationFormSettings {
  /** False when this type's form doesn't take applications. */
  enabled: boolean;
  /** When false, submit a general application with `pet_ids: []`. */
  pet_selection_enabled: boolean;
  max_pets: number;
  /** True when the applicant must accept `contracts.get(type)` first. */
  terms_required: boolean;
  template_id: string;
}

export interface PersonForm extends Form {
  type: PersonType;
  /** Application settings, for adopters and fosters. */
  application?: ApplicationFormSettings;
}

/**
 * An adoption fee rule for pets of one `species`. An `age` rule's
 * `adjustment` is the base fee for that age category. A `health`, `sex`, or
 * `size` rule's `adjustment` is a discount, 0-100 percent, off the base fee.
 * Every rule's `attribute_value` is a pet value: a `health` rule matches pets
 * whose `health` is `poor`, `good`, or `great`.
 */
export type AdoptionFeeRule = { species: PetSpecies; adjustment: number } & (
  | { attribute_type: "age"; attribute_value: PetAgeCategory }
  | {
      attribute_type: "health";
      attribute_value: Exclude<PetHealth, "unknown">;
    }
  | { attribute_type: "sex"; attribute_value: PetSex }
  | { attribute_type: "size"; attribute_value: PetSize }
);

export interface Contract {
  type: PersonType;
  /** Markdown. */
  content: string;
  updated_at: string | null;
}

export interface RateLimitInfo {
  /** Requests allowed per window for this key and endpoint. */
  limit: number;
  remaining: number;
  /** Unix time (seconds) when the window resets. */
  reset: number;
  /** Milliseconds to wait, sent on 429 responses. */
  retryAfterMs?: number;
}

export interface ApiResponseMeta {
  /** Include in support requests. */
  requestId?: string;
  /** The API version that answered, such as `3.3.0`. */
  apiVersion?: string;
  /** When the API built the response, as an ISO-8601 timestamp. */
  generatedAt?: string;
  rateLimit?: RateLimitInfo;
  /** True when the API returned the stored result of an earlier write with the same idempotency key. */
  idempotencyReplay?: boolean;
  /**
   * True while the account has sample data active. Responses then include
   * the sample pets and people alongside real records.
   */
  sampleData?: boolean;
  /** True when the API applied `publicOnly`. The SDK refuses a `publicOnly` response without it. */
  publicOnly?: boolean;
}
