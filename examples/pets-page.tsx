// app/pets/page.tsx
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

export const revalidate = 300;

export default async function PetsPage() {
  const { data: pets } = await pawplacer.pets.list({
    publicOnly: true,
    limit: 100,
  });

  return (
    <ul>
      {pets.map((pet) => (
        <li key={pet.id}>
          <a href={`/pets/${pet.id}`}>
            <img src={pet.photos?.[0]} alt="" />
            {pet.name}
          </a>
        </li>
      ))}
    </ul>
  );
}
