// app/pets/[id]/page.tsx
import { label, PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();
const form = await pawplacer.pets.getForm();

export default async function PetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const pet = await pawplacer.pets.get(id, { publicOnly: true });

  return (
    <main>
      <h1>{pet.name}</h1>
      <p>{label(form, "breed", pet.breed)}</p>
      <p>{label(form, "size", pet.size)}</p>
      <p>{pet.description}</p>
      <a href={`/pets/${pet.id}/apply`}>Apply to adopt</a>
    </main>
  );
}
