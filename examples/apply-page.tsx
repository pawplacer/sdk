// app/pets/[id]/apply/page.tsx
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();
const terms = await pawplacer.contracts.get("adopter");

export default async function ApplyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  async function apply(formData: FormData) {
    "use server";
    await pawplacer.people.create({
      type: "adopter",
      name: String(formData.get("name")),
      email: String(formData.get("email")),
      application: {
        pet_ids: [id],
        terms_accepted: formData.has("terms"),
      },
    });
  }

  // Add an input for each question your adopter form requires.
  return (
    <form action={apply}>
      <input name="name" placeholder="Name" required />
      <input name="email" type="email" placeholder="Email" required />
      <p>{terms.content}</p>
      <label>
        <input name="terms" type="checkbox" required /> I agree to the terms
      </label>
      <button type="submit">Apply</button>
    </form>
  );
}
