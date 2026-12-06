import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

export async function loadStaffDashboard() {
  const [pets, form] = await Promise.all([
    pawplacer.pets.list({ limit: 12 }),
    pawplacer.pets.getForm(),
  ]);

  return {
    pets: pets.data,
    total: pets.total,
    statuses: form.statuses,
    supportedSpecies: form.supported_species,
  };
}
