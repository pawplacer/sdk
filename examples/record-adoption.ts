import { PawPlacerClient } from "pawplacer-sdk";

const [petId, adopterId] = process.argv.slice(2);
if (!petId || !adopterId) {
  throw new Error("Usage: record-adoption.ts PET_ID ADOPTER_ID");
}

const client = new PawPlacerClient();
const form = await client.pets.getForm();
const status = form.fields.find((field) => field.key === "status");
const adopted = status?.options?.find(
  (option) => option.person_field === "adopter",
);
if (!adopted) throw new Error("This form has no active adoption status.");

const pet = await client.pets.update(petId, {
  status: adopted.value,
  adopter: { id: adopterId },
});
console.log(pet.name, pet.status, pet.outcome_date);
