import {
  type AdoptionFeeRule,
  API_VERSION,
  type FormField,
  type FormOption,
  label,
  PawPlacerApiError,
  PawPlacerClient,
  PawPlacerError,
  PawPlacerStaleUpdateError,
  type PET_SIZES,
  PET_SPECIES,
  type Person,
  type PersonCreateResult,
  type PersonInput,
  type Pet,
  type PetChanges,
  type PetInput,
  type PetListingAnswer,
  type PetSpecies,
  type PetUpdateOptions,
  type PetsApi,
  responseMeta,
  type WriteOptions,
} from "pawplacer-sdk";

const pawplacer = new PawPlacerClient({ apiKey: "test-api-key" });
const pets: PetsApi = pawplacer.pets;
const options: WriteOptions = { idempotencyKey: "submission-42" };
const updateOptions: PetUpdateOptions = { expectedUpdatedAt: new Date() };
const version: "3.3.0" = API_VERSION;
const species: readonly PetSpecies[] = PET_SPECIES;
const size: (typeof PET_SIZES)[number] = "x_small";

const echo = async (pet: Pet) =>
  pets.update(pet.id, { ...pet, description: "Calm" });
const workspaceField = (pet: Pet): unknown => pet.favorite_toy;
const dogs = (pet: Pet): PetListingAnswer | undefined => pet.good_with_dogs;
const firstPhoto = (pet: Pet): string | undefined => pet.photos?.[0];
const manySpecies = () =>
  pets.list({ species: ["dog", "cat"], status: ["available", "hold"] });

const minimal: PetInput = {
  name: "Max",
  species: "dog",
  sex: "male",
  age_category: "baby",
  status: "available",
};
const clearing: PetChanges = {
  shots_current: null,
  good_with_children: true,
  good_with_dogs: false,
  housetrained: "unknown",
  description: null,
  tags: null,
  favorite_toy: null,
};
const placement: PetChanges = {
  status: "adopted",
  adopter: { name: "Kai", email: "kai@example.org", home_check: true },
};
const olderForm: PetChanges = {
  foster: false,
  adopter: "Kai",
  reclaim_owner: null,
  foster_start_date: ["Spring"],
};
const legacyEcho: PetChanges = { name: null, species: null, status: null };
// @ts-expect-error
const hidden: PetChanges = { visible_to_adopters: null };
// @ts-expect-error
const nullCreate: PetInput = { ...minimal, name: null };
const legacyName = (pet: Pet): string => pet.name ?? "Unnamed";
const nextPage = async () => {
  const first = await pets.list({ limit: 50 });
  return first.nextCursor ? pets.list({ cursor: first.nextCursor }) : null;
};
// @ts-expect-error
const listAllOffset = () => pets.listAll({ offset: 20 });
const templateForm = async (pet: Pet) =>
  pets.getForm(pet.template_id, { timeout: 5_000 });
const settable = (option: FormOption) => option.settable !== false;

const capacity = (person: Person) =>
  person.type === "foster" ? person.capacity : undefined;
const skills = (person: Person): string[] | undefined =>
  person.type === "volunteer" ? person.skills : undefined;
const allPeople = () => pawplacer.people.list({ type: ["adopter", "foster"] });
const anyPerson = (id: string) => pawplacer.people.get(id);
const adopter: PersonInput = {
  type: "adopter",
  name: "Jane",
  email: "jane@example.com",
  home_type: "house",
};
// @ts-expect-error
const trainingAdopter: PersonInput = {
  type: "adopter",
  name: "Jane",
  status: "training",
};
const trainingFoster: PersonInput = {
  type: "foster",
  name: "Fran",
  status: "training",
};
const created = async (): Promise<string | undefined> =>
  ((await pawplacer.people.create(adopter)) satisfies PersonCreateResult)
    .application?.id;
// @ts-expect-error
const readApplication = (person: Person) => person.application.id;
// @ts-expect-error
const volunteerApplication: PersonInput = {
  type: "volunteer",
  name: "Val",
  application: { pet_ids: [] },
};
// @ts-expect-error
const adopterPets: PersonInput = {
  type: "adopter",
  name: "Jane",
  pets: [{ pet_id: "p1" }],
};
const surrender: PersonInput = {
  type: "surrender",
  name: "Sam",
  pets: [
    { pet_id: "p1", reason: "Moving" },
    { create: minimal, urgency: "high" },
    { name: "Biscuit", species: "cat", age_years: 11, reason: "Allergies" },
  ],
};
const linkedAndDescribed: PersonInput = {
  type: "surrender",
  name: "Sam",
  // @ts-expect-error
  pets: [{ pet_id: "p1", name: "Biscuit" }],
};
const feeLabel = (rule: AdoptionFeeRule) =>
  rule.attribute_type === "health"
    ? (rule.attribute_value satisfies "poor" | "good" | "great")
    : rule.attribute_value;

const labels = (field: FormField) =>
  field.options?.map((option) => option.label) ?? [];
const sizeLabel = async (pet: Pet): Promise<string | null> =>
  label(await pets.getForm(), "size", pet.size);
const fees = (): Promise<AdoptionFeeRule[]> => pawplacer.adoptionFees.list();
const details = (error: unknown) =>
  error instanceof PawPlacerApiError ? error.details.map((d) => d.field) : [];
const proxied = new PawPlacerClient({
  apiKey: "k",
  fetch: (input, init) => fetch(input, init),
});
const isApiError = (error: unknown) => error instanceof PawPlacerApiError;
const staleUpdatedAt = (error: unknown) =>
  error instanceof PawPlacerStaleUpdateError ? error.currentUpdatedAt : null;
const retryable = (error: unknown) =>
  error instanceof PawPlacerError && error.retryable;
const knownCode = (error: PawPlacerError): boolean =>
  error.code === "pet_not_found";
const remaining = async () =>
  responseMeta(await pets.list({ publicOnly: true }))?.rateLimit?.remaining;
const cancellable = (signal: AbortSignal) =>
  pets.get("DOG-1", { publicOnly: true, signal });
const debugClient = new PawPlacerClient({
  apiKey: "k",
  debug: (...args) => console.log(...args),
});

void [
  options,
  updateOptions,
  version,
  species,
  size,
  echo,
  workspaceField,
  dogs,
  firstPhoto,
  manySpecies,
  clearing,
  placement,
  olderForm,
  legacyEcho,
  hidden,
  nullCreate,
  legacyName,
  nextPage,
  listAllOffset,
  templateForm,
  settable,
  trainingAdopter,
  trainingFoster,
  created,
  readApplication,
  linkedAndDescribed,
  feeLabel,
  details,
  proxied,
  capacity,
  skills,
  allPeople,
  anyPerson,
  adopter,
  volunteerApplication,
  adopterPets,
  surrender,
  labels,
  sizeLabel,
  fees,
  isApiError,
  staleUpdatedAt,
  retryable,
  knownCode,
  remaining,
  cancellable,
  debugClient,
];
