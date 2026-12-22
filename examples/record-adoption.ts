import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

export async function recordAdoption(petId: string, adopterId: string) {
  return pawplacer.pets.update(petId, {
    status: "adopted",
    adopter: { id: adopterId },
  });
}
