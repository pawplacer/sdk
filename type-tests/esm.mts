import {
  API_VERSION,
  PawPlacerApiError,
  PawPlacerClient,
  PawPlacerStaleUpdateError,
  PET_SPECIES,
  type Pet,
  type PetSpecies,
  preparePetCreate,
  type PetUpdateOptions,
  type PetsApi,
  type WriteOptions,
} from "pawplacer-sdk";

const client = new PawPlacerClient({ apiKey: "test-api-key" });
const pets: PetsApi = client.pets;
const options: WriteOptions = { idempotencyKey: "sync:1" };
const updateOptions: PetUpdateOptions = {
  expectedUpdatedAt: "2026-11-28T21:28:11.123456+00:00",
};
const isApiError = (error: unknown) => error instanceof PawPlacerApiError;
const staleUpdatedAt = (error: unknown) =>
  error instanceof PawPlacerStaleUpdateError ? error.currentUpdatedAt : null;
const firstPet = async (): Promise<Pet | undefined> =>
  (await pets.list({ limit: 1 })).data[0];

void options;
void updateOptions;
void staleUpdatedAt;
void isApiError;
void firstPet;

const species: readonly PetSpecies[] = PET_SPECIES;
const version: "2.1.0" = API_VERSION;
const body = preparePetCreate({
  name: "Max",
  species: "dog",
  age_category: "young",
  sex: "male",
  size: "medium",
  status: "available",
});
const assignedFormUpdatedAt = async () =>
  (await pets.getForm("DOG-1")).record.updated_at;

void species;
void version;
void body;
void assignedFormUpdatedAt;
