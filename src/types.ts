export interface PawPlacerConfig {
  /** Defaults to `process.env.PAWPLACER_API_KEY`. */
  apiKey?: string;
  /** Defaults to `https://www.pawplacer.com`. */
  apiUrl?: string;
  /** Per-attempt timeout in milliseconds. Defaults to 10000. */
  timeout?: number;
  /** Request budget including retries. Defaults to 30000, or `timeout` when that is longer. */
  totalTimeout?: number;
  /** Retries for GETs, and for writes that carry an idempotency key. Defaults to 2. */
  retryLimit?: number;
  /** Maximum calculated backoff between retries in milliseconds. Defaults to 3000. A `Retry-After` wait can be longer. */
  retryBackoffLimit?: number;
  /** Logs each request and retry with `console.debug`. */
  debug?: boolean;
  /** Allows construction in a browser. Exposes your API key; local development only. */
  allowBrowser?: boolean;
  cache?: {
    /** Defaults to true. */
    enabled?: boolean;
    /**
     * Seconds to serve a cached response before revalidating. Defaults to the
     * API's `Cache-Control: max-age` (currently 60 seconds). With `0`, reads
     * within the API's stale window return the previous response while it
     * refreshes; use `forceRefresh` or `enabled: false` for reads that must be current.
     */
    ttlSeconds?: number;
    /** Maximum cached responses. Defaults to 1000. */
    maxSize?: number;
  };
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface FormField {
  field_key: string;
  label: string;
  field_type: string;
  required: boolean;
  help_text?: string | null;
  placeholder?: string | null;
  options?: string[] | null;
  options_by_species?: Record<string, string[]>;
  sync_to_column?: string | null;
  template_id?: string | null;
  section_id?: string | null;
  section?: string | null;
  section_order?: number;
  field_order?: number;
  hidden?: boolean;
  internal_only?: boolean;
}

export interface WriteOptions {
  /**
   * Sent as the `Idempotency-Key` header. Defaults to a random UUID per call.
   * Pass a stable key (e.g. `sync:${externalId}`) so a replayed job returns the
   * original result instead of writing twice. `false` sends no key.
   */
  idempotencyKey?: string | false;
}

export interface PetUpdateOptions extends WriteOptions {
  expectedUpdatedAt?: string;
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
export const PET_AGE_CATEGORIES = ["youngest", "young", "adult", "senior"] as const;
export type PetAgeCategory = (typeof PET_AGE_CATEGORIES)[number];
export const PET_SEXES = ["male", "female", "unknown"] as const;
export type PetSex = (typeof PET_SEXES)[number];
export const PET_SIZES = ["xSmall", "small", "medium", "large", "xLarge"] as const;
export type PetSize = (typeof PET_SIZES)[number];
export const PET_HEALTH_STATUSES = ["unknown", "poor", "good", "great"] as const;
export type PetHealthStatus = (typeof PET_HEALTH_STATUSES)[number];
/**
 * Default pet status names. Accounts can rename these and add their own, so
 * any status name, label, or status UUID configured in PawPlacer is accepted.
 */
export type PetStatus =
  | "intake"
  | "stray"
  | "available"
  | "fostered"
  | "hold"
  | "medicalTreatment"
  | "adopted"
  | "deceased"
  | "euthanized"
  | "transferred"
  | "returnedToOwner"
  | "archived"
  | "other"
  | (string & {});
export const PET_COMPATIBILITIES = [
  "activeLifestyle",
  "cats",
  "disabledMental",
  "disabledPhysical",
  "dogs",
  "families",
  "firstTimeOwners",
  "frequentTravelers",
  "houseTrained",
  "kids",
  "otherPets",
  "outdoorsLiving",
  "sedentaryLifestyle",
  "seniors",
  "smallApartments",
] as const;
export type PetCompatibility = (typeof PET_COMPATIBILITIES)[number];
export const PET_TEMPERAMENTS = [
  "affectionate",
  "aggressive",
  "cuddly",
  "curious",
  "docile",
  "energetic",
  "fearful",
  "gentle",
  "independent",
  "loyal",
  "mischievous",
  "moody",
  "playful",
  "protective",
  "quiet",
  "rough",
  "shy",
  "smart",
  "social",
  "stubborn",
  "vocal",
] as const;
export type PetTemperament = (typeof PET_TEMPERAMENTS)[number];

/** Pet returned by `pets.list`, `pets.get`, `pets.create`, and `pets.update`. */
export interface Pet {
  internal_custom_field_data?: Record<string, unknown>;
  id: string;
  name: string;
  /** Empty string when not set. */
  species: PetSpecies | "";
  /** Empty string when not set. */
  age_category: PetAgeCategory | "";
  /** Empty string when not set. */
  sex: PetSex | "";
  /** Empty string when not set. */
  size: PetSize | "";
  /** The status's display label, e.g. `"Available"` or `"Medical Treatment"`. */
  status: string;
  /** Empty string when not set. */
  health: PetHealthStatus | "";
  breed: string[];
  color: string[];
  /** Usually null: an age sent as years and months is stored as an estimated `age_birthday`. */
  age_years: string | null;
  /** Usually null: an age sent as years and months is stored as an estimated `age_birthday`. */
  age_months: string | null;
  age_birthday: string | null;
  description: string;
  spayed: boolean;
  adoption_fee: string;
  /** Fee from the account's adoption fee rules, when the pet has no manual `adoption_fee`. */
  global_adoption_fee?: number | null;
  /** Always null: microchip IDs are private intake data and are never returned. */
  microchip_id: string | null;
  good_with: PetCompatibility[];
  bad_with: PetCompatibility[];
  temperaments: PetTemperament[];
  image_urls: string[];
  /** First image, or null. */
  image_url: string | null;
  coat_length: string | null;
  custom_field_data: Record<string, unknown>;
  /** Always null: custom IDs are private intake data and are never returned. You can still pass one to `pets.get`, `pets.update`, and `pets.getForm`. */
  custom_id: string | null;
  intake_date: string | null;
  outcome_date: string | null;
  primary_veterinarian: string | null;
  show_public: boolean;
  special_needs: string[];
  tags: string[];
  status_change_notes: string | null;
  /** Display text, such as `45lbs` or `small`. Null when no weight is recorded. */
  weight: string | null;
  adopted_by: string | null;
  adopted_on: string | null;
  /** Other names the pet goes by, or null. */
  alternative_names?: string | null;
  /** Date the hold ends, for a pet on Hold or a Stray. */
  hold_until?: string | null;
  /** True for pets that came from PawPlacer's sample data. */
  is_sample?: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * `name`, `species`, `age_category`, `sex`, and `status` are always required.
 * The API also requires every field `pets.getForm()` reports as `required`
 * that isn't `hidden`.
 */
export interface PetCreateInput {
  name: string;
  species: PetSpecies;
  age_category: PetAgeCategory;
  sex: PetSex;
  /** An active workspace status name, label, or UUID. A status with the Adopted role is refused: record adoptions in PawPlacer. */
  status: PetStatus;
  size?: PetSize;
  health?: PetHealthStatus;
  breed?: string[];
  color?: string[];
  /** Whole years as digits, e.g. `"3"`. Stored as an estimated `age_birthday`. */
  age_years?: string;
  /** Whole months as digits, e.g. `"6"`. Stored as an estimated `age_birthday`. */
  age_months?: string;
  age_birthday?: string;
  description?: string;
  spayed?: boolean;
  adoption_fee?: string | number;
  microchip_id?: string;
  good_with?: PetCompatibility[];
  bad_with?: PetCompatibility[];
  temperaments?: PetTemperament[];
  image_urls?: string[];
  coat_length?: string;
  /** Keys come from `pets.getForm()`. On update, keys are merged into the existing data. */
  custom_field_data?: Record<string, unknown>;
  /** Your own ID for the pet. `pets.get`, `pets.update`, and `pets.getForm` accept it in place of the UUID. */
  custom_id?: string;
  /** Other names the pet goes by. */
  alternative_names?: string;
  /** Date the hold ends (ISO 8601). Only while the status is Hold or Stray; send that status in the same request when changing it. */
  hold_until?: string;
  /** Labels from the workspace's pet tags: the tags field's `options` in `pets.getForm()`. Replaces the pet's tags on update. */
  tags?: string[];
  /** Status UUID. Overrides `status`. */
  custom_status_id?: string;
  intake_date?: string;
  /** Stored in custom field data; not returned on the pet. */
  location_found?: string;
  outcome_date?: string;
  /** Veterinarian UUID. */
  primary_veterinarian_id?: string;
  /** Stored in custom field data; not returned on the pet. */
  reason_for_surrender?: string;
  show_public?: boolean;
  special_needs?: string[];
  status_change_notes?: string;
  /** Pet form template UUID. */
  template_id?: string;
  weight?: string;
}

/**
 * Partial pet update. Omitted and `null` fields are unchanged. To clear a
 * field, send `[]` for lists, or `""` for text fields such as `description`,
 * `weight`, `intake_date`, or `adoption_fee`. Fields the pet form requires
 * can't be cleared, and neither can `health`, `size`, `age_years`, or `age_months`.
 */
export type PetUpdateInput = Partial<PetCreateInput>;

export interface PetListParams {
  /** 1-100. Defaults to 20. */
  limit?: number;
  offset?: number;
  species?: PetSpecies;
  /** Status name or label, e.g. `"available"`. */
  status?: PetStatus;
  /** Matches name, breed, and description. */
  search?: string;
  /** ISO-8601 timestamp. Only pets updated since then. */
  updated_since?: string;
}

export type PetListResponse = PaginatedResponse<Pet>;

export interface PetFormStatus {
  id: string;
  name: string;
  label: string;
  care_state: string;
}

export interface PetFormRecord {
  id: string;
  species: string | null;
  updated_at: string;
}

export interface PetForm {
  fields: FormField[];
  workspace: { name: string };
  statuses: PetFormStatus[];
  supported_species: string[];
  record?: PetFormRecord;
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
/** Statuses the SDK types allow on create. Adopters can't be `training`. */
export const PERSON_CREATE_STATUSES = ["pending", "active", "training", "inactive"] as const;
export type PersonCreateStatus = (typeof PERSON_CREATE_STATUSES)[number];

/** Adopter, foster, surrender, or volunteer returned by the API. */
export interface Person {
  id: string;
  type: PersonType;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: PersonStatus | (string & {});
  status_change_notes: string | null;
  custom_field_data: Record<string, unknown>;
  tags: string[];
  /** Foster capacity. Null for other types. */
  capacity: number | null;
  /** Volunteers only. */
  skills?: string[];
  /** Volunteers only. */
  interests?: string[];
  /** Volunteers only. */
  preferred_roles?: string[];
  /** Volunteers only. */
  languages?: string[];
  /** Linked pet UUIDs returned when creating a surrender. */
  pet_ids?: string[];
  /** Present when the person was created with an `application`. */
  application?: PersonApplication;
  created_at: string;
  updated_at: string;
}

export interface PersonApplication {
  id: string;
  pet_ids: string[];
  submitted_at: string;
}

export interface PersonApplicationCreateInput {
  /** PawPlacer pet UUIDs the applicant selected (1-5, unique). */
  pet_ids: readonly string[];
  /** Required when the workspace form requires terms. Set to true after the applicant accepts them. */
  terms_accepted?: boolean;
  /** Form template UUID from `people.getForm(type).application`. If the form changed since, the API returns 409 `form_changed`. */
  template_id?: string;
  /** Your own user ID for the applicant. */
  external_user_id?: string;
}

export interface PersonCreateInput {
  type: PersonType;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  status?: PersonCreateStatus;
  /** Keys come from `people.getForm(type)`. */
  custom_field_data?: Record<string, unknown>;
  /** Fosters only. Whole number of pets. */
  capacity?: number | null;
  /** Volunteers only. */
  skills?: string[];
  /** Volunteers only. */
  interests?: string[];
  /** Volunteers only. */
  preferred_roles?: string[];
  /** Volunteers only. */
  languages?: string[];
  /** Labels from the workspace's tags for this person type: the tags field's `options` in `people.getForm(type)`. Not with `application`. */
  tags?: string[];
  /** Adopters and fosters only. Creates a pending person and their application in one request. */
  application?: PersonApplicationCreateInput;
  /** Surrenders only. Existing or new pets to save with the surrender. */
  pets?: SurrenderPetCreateInput[];
}

export const SURRENDER_URGENCIES = ["low", "normal", "high", "urgent"] as const;
export type SurrenderUrgency = (typeof SURRENDER_URGENCIES)[number];

export interface SurrenderPetCreateInput {
  /** UUID of an existing pet to link. Use this or `create`. */
  pet_id?: string | null;
  /** A new pet to create and link in the same transaction as the surrender. */
  create?: PetCreateInput;
  reason?: string | null;
  urgency?: SurrenderUrgency;
  notes?: string | null;
  custom_data?: Record<string, unknown>;
}

export interface PersonListParams {
  type: PersonType;
  /** 1-100. Defaults to 20. */
  limit?: number;
  offset?: number;
  status?: PersonStatus | (string & {});
  /** Free-text search. */
  search?: string;
  /** ISO-8601 timestamp. Only people updated since then. */
  updated_since?: string;
}

export interface PersonListResponse extends PaginatedResponse<Person> {
  type: PersonType;
}

export interface ApplicationFormSettings {
  template_id: string;
  terms_required: boolean;
  max_pets: number;
  pet_selection_enabled: boolean;
  enabled: boolean;
}

export interface PersonForm {
  type: PersonType;
  fields: FormField[];
  application?: ApplicationFormSettings;
}

export interface AdoptionFeeEntry {
  species: string;
  attribute_type: string;
  attribute_value: string;
  adjustment: number;
}

export interface AdoptionFeesResponse {
  fees: AdoptionFeeEntry[];
}

export interface ContractResponse {
  type: PersonType;
  content: string;
  updated_at: string | null;
}

export interface ApiError {
  message: string;
  error: string;
  code: string;
  request_id: string;
  status?: number;
  errors?: unknown;
  details?: unknown;
  docs?: string;
  hint?: string;
  [key: string]: unknown;
}

export interface RateLimitInfo {
  /** Requests allowed per window for this key and endpoint. */
  limit: number;
  remaining: number;
  /** Unix time (seconds) when the window resets. */
  reset: number;
  /** Seconds to wait, sent on 429 responses. */
  retryAfter?: number;
}

export interface ApiResponseMeta {
  /** Include in support requests. */
  requestId?: string;
  apiVersion?: string;
  generatedAt?: string;
  rateLimit?: RateLimitInfo;
  /** True when the API returned the stored result of an earlier write with the same idempotency key. */
  idempotencyReplay?: boolean;
  /**
   * True while the account has sample data active. Responses then include
   * the sample pets and people alongside real records.
   */
  sampleData?: boolean;
}
