# PawPlacer SDK

The TypeScript client for the PawPlacer API: pets, people, applications, forms, adoption fees, and contracts. It runs on your server (Node.js, Bun, Deno, and edge runtimes such as Vercel Edge and Cloudflare Workers) and refuses to run in a browser or a Web Worker, so your API key stays secret. It has no dependencies.

## Install

```bash
npm install pawplacer-sdk
```

SDK 3.3 requires Node.js 22.12 or newer.

## Quick start

Create an API key in PawPlacer under **Settings > SDK/API** and put it in `PAWPLACER_API_KEY` on your server. A **Read only** key is enough for a site that only lists pets. A site that takes applications, and any job that changes records, needs a **Write + read** key. Create one client per process and reuse it:

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

const { data, total } = await pawplacer.pets.list({ publicOnly: true });

console.log(`${total} pets are looking for a home`);
for (const pet of data) {
  console.log(pet.name, pet.photos?.[0] ?? "");
}
```

## Public adoption pages

For anything adopters see, pass `publicOnly: true` to `pets.list` and `pets.get`. You get only the pets your PawPlacer adoption pages list (a public status, **Visible to adopters** on, and not sample data), `total` counts only those, and `pets.get` answers 404 `pet_not_found` for any other pet. The filter runs in the API, and the SDK throws if the API didn't apply it.

It filters pets, not fields: a listed pet still has staff fields such as `intake_date`, so choose the fields you publish. Values are stable keys such as `x_small`; `label(form, key, value)` gives the text to show, from the form's option labels:

```ts
import { label, PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();
const form = await pawplacer.pets.getForm();

const { data } = await pawplacer.pets.list({ publicOnly: true, limit: 12 });
for (const pet of data) {
  const facts = [
    label(form, "species", pet.species),
    label(form, "size", pet.size),
    label(form, "good_with_dogs", pet.good_with_dogs),
  ];
  console.log(pet.name, facts.filter(Boolean).join(" · "));
}
```

`label(form, "size", "x_small")` gives `"Extra Small"`, and `label(form, "good_with_dogs", true)` gives `"Yes"`. Lists are joined with commas, yes/no fields give `"Yes"` or `"No"`, an empty value gives `null`, and a value that matches no option, such as one your staff added, comes back unchanged.

[`examples/adoption-site.ts`](./examples/adoption-site.ts) is a complete adoption site backend on `node:http`: a cached pet listing, profiles, the application form with its terms, and applications, with every PawPlacer error mapped to a status for the browser.

New workspaces can start with sample pets and people. Responses include them while sample data is active, `responseMeta(result)?.sampleData` is `true`, and sample pets have `is_sample: true`; `publicOnly` leaves them out. Keep or clear the sample data in **Settings > Danger Zone** before pointing a website at the workspace.

## Records and values

Every field is one key in one shape, the same when you read it and when you write it. Your workspace's own fields are plain keys beside the built-in ones, typed `unknown`; `pets.getForm()` and `people.getForm(type)` list every key.

- Unset text, dates, and choices are `null`, and unset lists are `[]`.
- A field a form hides isn't part of the record, and internal-only fields come back only from `pets.get(id, { includeInternal: true })` with a key allowed to read them, so the types mark form fields optional.
- A pet saved before `name`, `species`, `sex`, `age_category`, and `status` were required can read `null` for them. You can send that `null` back unchanged, but a write can't clear one that has a value.
- The SDK's input types take keys. The HTTP API and the CLI also accept labels (`"Extra Small"`), numbers as strings, and `"true"` or `"false"`.

| Key                                  | Values                                                                                                                                                                                                                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `species`                            | `dog`, `cat`, `rabbit`, `horse`, `small_furry`, `bird`, `barnyard`, `reptile`, `scales_fins_other`, `invertebrate`                                                                                                                                                          |
| `sex`                                | `male`, `female`, `unknown`                                                                                                                                                                                                                                                 |
| `age_category`                       | `baby`, `young`, `adult`, `senior`                                                                                                                                                                                                                                          |
| `size`                               | `x_small`, `small`, `medium`, `large`, `x_large`                                                                                                                                                                                                                            |
| `health`                             | `unknown`, `poor`, `good`, `great`                                                                                                                                                                                                                                          |
| `good_with`, `bad_with` (deprecated) | `active_lifestyle`, `cats`, `disabled_mental`, `disabled_physical`, `dogs`, `families`, `first_time_owners`, `frequent_travelers`, `house_trained`, `kids`, `other_pets`, `outdoors_living`, `sedentary_lifestyle`, `seniors`, `small_apartments`, and any your staff added |
| `temperaments`                       | `affectionate`, `playful`, `shy`, `social`, the rest of `PET_TEMPERAMENTS`, and any your staff added                                                                                                                                                                        |
| `status`                             | `available`, `hold`, `medical_treatment`, `returned_to_owner`, the rest of your statuses, and keys starting with `custom_` for the ones you created; the status field's `options` list every one, and mark those a write can't set `settable: false`                        |
| Person `type`                        | `adopter`, `foster`, `surrender`, `volunteer`                                                                                                                                                                                                                               |
| Person `status`                      | `pending`, `active`, `training`, `inactive`, `denied`, `suspended`, `blocked`                                                                                                                                                                                               |

The fixed lists are exported as `PET_SPECIES`, `PET_SEXES`, `PET_AGE_CATEGORIES`, `PET_SIZES`, `PET_HEALTH`, `PET_COMPATIBILITIES`, `PET_TEMPERAMENTS`, `PERSON_TYPES`, `PERSON_STATUSES`, `SURRENDER_URGENCIES`, and `FORM_FIELD_TYPES`.

## Pets

### Listing answers

When the pet form has **Compatibility & house training** enabled, you can edit one answer without replacing the pet's `good_with` or `bad_with` lists. Use `good_with_children`, `good_with_cats`, `good_with_dogs`, `housetrained`, `shots_current` and, for cats, `declawed`. The last two report saved answers and exclude suggestions from medical records.

Answers are `true`, `false` or `null`. Both unknown and unanswered read as `null`. Omit a key to keep its answer or send `null` to clear a yes or no. Writes also accept the strings `"true"`, `"false"`, `"null"`, `"yes"`, `"no"` and `"unknown"`.

Starting with 3.2, a custom question that already uses a standard key gets a suffix such as `good_with_dogs_2`. Check the form for its exact key. Earlier API versions keep the original custom keys.

The `good_with` and `bad_with` lists are deprecated for standard answers. They still work for shelter-specific choices. Writing either list replaces the entire list. Check `pets.getForm()` for available keys. The SDK exports `PET_LISTING_FIELDS`, `PET_LISTING_ANSWERS`, `PetListingField`, `PetListingAnswer` and `PetListingInput`.

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const client = new PawPlacerClient();
await client.pets.update("DOG-42", {
  good_with_dogs: true,
  housetrained: false,
  shots_current: null,
});
```

### List

`pets.list` returns one page, newest first. It filters by `status` and `species` (one value or several), `search` (name, breed, and description), `updatedSince` (a `Date` or ISO-8601 string), and `publicOnly`, with `limit` (1-100, default 20). Pass `offset` for page numbers, or the page's `nextCursor` as `cursor` to get the page after it. Each page has `data`, `total`, `limit`, `offset`, `hasMore`, and `nextCursor`, which is `null` on the last page.

`pets.listAll` goes through every page by cursor as you iterate, so pets added or changed while it runs can't make it skip or repeat one; its `limit` is the page size:

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

const pets = pawplacer.pets.listAll({ status: ["available", "hold"] });
for await (const pet of pets) {
  console.log(pet.custom_id ?? pet.id, pet.name, pet.status);
}
```

### Get

`pets.get` takes the pet's UUID or your `custom_id`. `includeInternal` adds the fields staff marked internal-only, for a key with **Read internal pet fields**:

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

const max = await pawplacer.pets.get("DOG-2026-001", { includeInternal: true });

console.log(max.name, max.microchip_id ?? "no microchip on file");
```

### Create

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

const max = await pawplacer.pets.create({
  name: "Max",
  species: "dog",
  sex: "male",
  age_category: "young",
  birthday: "2025-03-14",
  breed: ["Labrador Retriever"],
  size: "large",
  spayed: true,
  status: "available",
  custom_id: "DOG-2026-001",
});

console.log(`Created ${max.name} (${max.id})`);
```

`name`, `species`, `sex`, `age_category`, and `status` are always required, plus every field your pet form marks `required`; the API names anything missing or unknown in the error's `details`. Pets in a public status are listed automatically unless the workspace controls visibility per pet. In that case, new pets start hidden. `custom_id` is unique in the workspace, so a second create with the same one fails with an error; with Pet ID automation on, `custom_id: null` assigns a new ID.

### Record a placement

Send the contact with the pet. PawPlacer saves both together, so you won't end up with a new person if the pet update fails. These examples record three separate events.

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const client = new PawPlacerClient();
await client.pets.update("DOG-42", {
  status: "adopted",
  adopter: { name: "Kai Lee", email: "kai@example.org" },
  outcome_date: "2026-11-01",
});
await client.pets.update("CAT-12", {
  status: "fostered",
  foster: { id: "74210a65-ae78-4ab2-b48a-3a4ec68a812f" },
  foster_start_date: "2026-11-01",
});

await client.pets.update("DOG-73", {
  status: "returned_to_owner",
  reclaim_owner: { name: "Sam Lee", phone: "415-555-0138" },
  outcome_date: "2026-11-02",
});
```

**Adoption.** A name and valid email are required. To find a saved adopter, call `client.people.list({ type: "adopter", search: "Kai" })`. Send `adopter: { id }` for a pending or active adopter who has both on file. Sending a name creates a new person even if the email matches. PawPlacer closes any active foster assignment, removes the public listing and records no payment. Use PawPlacer for checkout, date corrections and adoption returns.

**Foster care.** You can set `status: "fostered"` now and add the foster later. A saved foster must be active or in training and have room. To create an active foster, send `foster: { name: "Sam Lee" }`. You can include other fields from `client.people.getForm("foster")`.

**Return to owner.** The contact is optional. To link a saved person, pass `reclaim_owner: { type, id }`. The type can be `owner`, `volunteer`, `surrender`, `adopter`, `foster` or `donor`. To add a new volunteer, surrender, adopter or foster, send the type and their form fields.

Dates default to today in your workspace. Pick a day during the pet's current stay, no later than today. An adoption or return can't come before the current foster assignment.

Use the same fields with `pets.create` or a surrender's `pets[].create`. Give each event its own key. If you lose the response, retry the same request with that key. Leave the contact out of later edits. Older forms can still store ordinary answers under the same keys.

See [record-adoption.ts](https://github.com/pawplacer/sdk/blob/master/examples/record-adoption.ts) for a staff tool that uses a saved adopter and the status key from your pet form.

### Check a contact before saving

`PLACEMENT_FIELDS` lists the three contact keys. The pet form's status options tell you which contact to ask for (`person_field`) and whether it's required (`person_required`). To show errors beside each input, check the contact locally.

```ts
import { placementContactErrors } from "pawplacer-sdk";

const errors = placementContactErrors("adopter", {
  name: "Kai Lee",
  email: "kai@",
});
if (errors.email) console.log(errors.email);
```

An empty object means the local checks passed. PawPlacer checks saved contacts, workspace fields and foster capacity when you submit. The SDK throws `PawPlacerInputError` for local errors. For API errors, look in `PawPlacerApiError.details` for the field path, such as `pets[1].create.adopter.email`.

### Update

`pets.update` applies only the keys whose value differs from the pet's, so you can send back a pet you read with one field changed. Read-only keys are ignored, and `null` clears an optional field. Pass the `updated_at` you read as `expectedUpdatedAt`, and the update saves only if nobody changed the pet since; otherwise it throws `PawPlacerStaleUpdateError` and changes nothing:

```ts
import { PawPlacerClient, PawPlacerStaleUpdateError } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

export async function setDescription(petId: string, description: string) {
  for (let attempt = 1; ; attempt++) {
    const pet = await pawplacer.pets.get(petId);
    try {
      return await pawplacer.pets.update(
        pet.id,
        { ...pet, description },
        { expectedUpdatedAt: pet.updated_at },
      );
    } catch (error: unknown) {
      if (!(error instanceof PawPlacerStaleUpdateError) || attempt === 3) {
        throw error;
      }
    }
  }
}
```

- `status_change_notes` is saved only with a status change in the same update.
- `age_years` and `age_months` set an estimated `birthday`, and `age_category` follows the birthday. A write that includes `birthday` ignores `age_years` and `age_months`.
- `hold_until` is accepted only while the status is Hold or Stray, so send that status with it.
- `adoption_fee` reads as the fee to show: the pet's own, or the one from your adoption fee rules. Writing it sets the pet's own fee, and `null` lets the rules apply again.
- `visible_to_adopters` and `template_id` can't be cleared, and nor can `name`, `species`, `sex`, `age_category`, or `status` once they have a value.

### Sync from another system

Key the sync on `custom_id`: look the pet up by your ID, then update it or create it with that ID:

```typescript
import { PawPlacerClient, PawPlacerError, type PetInput } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

async function findPet(customId: string) {
  try {
    return await pawplacer.pets.get(customId);
  } catch (error) {
    if (error instanceof PawPlacerError && error.code === "pet_not_found") {
      return null;
    }
    throw error;
  }
}

export async function syncPet(externalId: string, pet: PetInput) {
  const existing = await findPet(externalId);
  return existing
    ? pawplacer.pets.update(existing.id, pet)
    : pawplacer.pets.create({ ...pet, custom_id: externalId });
}
```

`custom_id` is unique, so a rerun updates the pet and a racing second create fails with an error instead of saving a duplicate. It reads first, and `update` applies only the keys that changed, so a pet that hasn't changed costs reads, not writes.

## People and applications

People are adopters, fosters, surrenders, and volunteers. `people.list` returns every type unless you pass `type` (one or several), and filters by `status`, `search`, and `updatedSince`; `people.listAll` goes through every page by cursor, and `people.get(id)` finds a person of any type. Check `type` to reach the fields only one type has:

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

const { data } = await pawplacer.people.list({
  type: ["foster", "volunteer"],
  status: "active",
});

for (const person of data) {
  if (person.type === "volunteer") {
    console.log(person.name, person.skills?.join(", "));
  } else {
    console.log(person.name, person.email);
  }
}
```

`people.create` needs `type`, `name`, and every field the type's form marks `required`. Every default form requires `email`. Workspace fields are plain keys. A new person starts `pending` unless you send a `status`: an adopter can start `pending`, `active`, `inactive`, `denied`, or `blocked`, and other types can also start `training` or `suspended`.

### Applications

To start a prescreen, use `await pawplacer.people.create({ type: "adopter", name: "Jane Smith", email: "jane@example.com", prescreen: true })`. This also works for fosters and volunteers. A second prescreen for the same email and role is refused. Staff can use **Send full application** from the Inbox or pending profile. The personal link attaches the answers to that profile.

An adopter or foster `application` creates the pending person and saves their answers in application history. Pass `pet_ids: []` for a general application, including when `pet_selection_enabled` is false. When applicants can choose pets, send up to `max_pets` distinct pet IDs. Load the form once, and show the terms from `contracts.get(type)` when `terms_required` is true.

Make a submission ID when the applicant opens the form and send it as `idempotencyKey`. If their submit is sent again (a double click, or your server retrying), the same ID returns the application already saved instead of saving a second one. Any string works:

```typescript
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();
const form = await pawplacer.people.getForm("adopter");
const askable = new Set(
  form.fields
    .filter((field) => !field.internal && field.key !== "tags")
    .map((field) => field.key),
);

export async function apply(
  submissionId: string,
  petIds: string[],
  applicant: {
    name: string;
    email: string;
    termsAccepted: boolean;
    answers: Record<string, unknown>;
  },
) {
  const { application } = form;
  if (!application?.enabled) {
    throw new Error("This shelter isn't taking applications online.");
  }
  if (petIds.length && !application.pet_selection_enabled) {
    throw new Error("This form only accepts general applications.");
  }
  const answers = Object.fromEntries(
    Object.entries(applicant.answers).filter(([key]) => askable.has(key)),
  );
  return pawplacer.people.create(
    {
      ...answers,
      type: "adopter",
      name: applicant.name,
      email: applicant.email,
      application: {
        pet_ids: petIds,
        template_id: application.template_id,
        terms_accepted: applicant.termsAccepted,
      },
    },
    { idempotencyKey: submissionId },
  );
}
```

Send only the answers the form asks for: unknown keys are refused, and an application can't carry `tags`. If staff replaced the form since you loaded it, the API answers 409 `form_changed`; reload it and ask the applicant again. A site that takes applications needs a **Write + read** key on its server.

### Surrenders

A surrender's `pets` creates new pets with `create`, links existing pets by `pet_id`, or describes a pet (its `name`, `species`, and other details) for staff to review before any pet is created, all in the same transaction as the surrender. Each entry can also carry `reason`, `urgency` (`low`, `normal`, `high`, `urgent`), and `notes`, and the response's `pet_ids` lists the linked and created pets in the order sent:

```typescript
import { PawPlacerClient, type PetInput } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

export async function recordSurrender(
  owner: { name: string; email: string },
  pet: PetInput,
) {
  return pawplacer.people.create({
    type: "surrender",
    name: owner.name,
    email: owner.email,
    pets: [{ create: pet }],
  });
}
```

## Forms

`pets.getForm()` and `people.getForm(type)` describe your forms: every field in display order with its `key`, `label`, `type`, `required`, `options`, `section`, `help_text`, `placeholder`, and `internal`. `pets.getForm()` is the default pet form, and `pets.getForm(pet.template_id)` is the form a pet uses. `people.getForm(type)` adds the `application` settings for adopters and fosters.

```ts
import { PawPlacerClient } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

const { workspace, fields } = await pawplacer.pets.getForm();

console.log(workspace.name);
for (const field of fields) {
  console.log(`${field.key}: ${field.label} (${field.type})`);
}
```

The status field's `options` list every status, with `settable: false` on those a write can't set; `breed`, `color`, and `coat_length` have `options_by_species`; `primary_veterinarian_id` lists your vets. Forms change only when staff edit them, so load them once per process and refresh them on an interval rather than on every request.

## Errors

Every error the SDK throws is a `PawPlacerError` with a stable `code`, a `retryable` flag, and the `requestId` when the API answered (include it when you contact support). Handle errors by `code`:

```ts
import { PawPlacerApiError, PawPlacerError } from "pawplacer-sdk";

export function describeError(error: unknown): string {
  if (!(error instanceof PawPlacerError)) {
    return error instanceof Error ? error.message : String(error);
  }
  switch (error.code) {
    case "api_key_required":
    case "invalid_api_key":
      return "PawPlacer refused the API key. Check PAWPLACER_API_KEY.";
    case "insufficient_scope":
      return "This key is Read only. Create a Write + read key in Settings > SDK/API.";
    case "validation_failed":
      return error instanceof PawPlacerApiError && error.details.length > 0
        ? error.details
            .map((problem) => `${problem.field} ${problem.error}`)
            .join("\n")
        : error.message;
    case "rate_limited": {
      const wait =
        error instanceof PawPlacerApiError ? error.retryAfterMs : undefined;
      return `Rate limited. Try again in ${Math.ceil((wait ?? 60_000) / 1000)}s.`;
    }
    default:
      return error.requestId
        ? `${error.message} (PawPlacer request ${error.requestId})`
        : error.message;
  }
}
```

| Class                              | Thrown when                                                                                                                                                                                | `code`                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `PawPlacerApiError`                | The API answered with a non-2xx status. Has `status`, `details` (each refused `field` and its `error`), `hint`, `docs`, and `retryAfterMs`. Retryable for 408, 429, 500, 502, 503, and 504 | From the API, or `http_<status>`                                                                 |
| `PawPlacerStaleUpdateError`        | A guarded update found the pet changed. A `PawPlacerApiError` with `currentUpdatedAt`                                                                                                      | `stale_update`                                                                                   |
| `PawPlacerConnectionError`         | The API couldn't be reached or didn't answer in time. Retryable                                                                                                                            | `network_error`, `timeout`                                                                       |
| `PawPlacerResponseValidationError` | A 2xx response wasn't JSON or the expected shape, or the API isn't version 3. `payload` holds the body                                                                                     | `invalid_response`                                                                               |
| `PawPlacerInputError`              | An argument, option, or required field was missing or invalid. Nothing was sent                                                                                                            | `invalid_input`, `api_key_required`, `invalid_api_key`, `invalid_api_url`, `browser_not_allowed` |
| `PawPlacerError`                   | The call's `signal` was aborted. `cause` is the signal's reason                                                                                                                            | `aborted`                                                                                        |

| Status | `code`                                                                           | Usually means                                                                     |
| ------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 400    | `validation_failed`, `bad_request`, `malformed_json`, `unsupported_content_type` | An unknown key, a value the form doesn't allow, or a missing required field       |
| 401    | `api_key_required`, `invalid_api_key`                                            | A missing or invalid API key                                                      |
| 403    | `insufficient_scope`, `sample_workspace_unavailable`                             | The key's access doesn't allow this, for example a Read only key on a write       |
| 404    | `pet_not_found`, `person_not_found`, `form_unavailable`, `not_found`             | Not found, or not public with `publicOnly`                                        |
| 409    | `idempotency_conflict`, `form_changed`                                           | An idempotency key reused with a different payload, or a changed application form |
| 412    | `stale_update`                                                                   | The pet changed after the `expectedUpdatedAt` you sent                            |
| 413    | `payload_too_large`                                                              | The request body is too large                                                     |
| 422    | `pet_adoption_flow_required`, `invalid_pets`                                     | Missing adopter, or a pet that can't be applied for                               |
| 429    | `rate_limited`                                                                   | Rate limited: wait `retryAfterMs`                                                 |
| 500    | `internal_error`                                                                 | Something failed in PawPlacer; the SDK retries it                                 |

## Configuration

```ts
import { PawPlacerClient } from "pawplacer-sdk";

export const pawplacer = new PawPlacerClient({
  apiKey: process.env.PAWPLACER_STAFF_KEY,
  timeout: 10_000,
  maxRetries: 3,
  debug: (...args: unknown[]) => console.debug("[pawplacer]", ...args),
});
```

| Option       | Default                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiKey`     | `PAWPLACER_API_KEY`                                                                                                                            |
| `apiUrl`     | `PAWPLACER_API_URL`, then `https://www.pawplacer.com`. It must be https; http works only for `localhost`, `127.0.0.1`, and `[::1]`             |
| `timeout`    | 30000 milliseconds for a whole call: every attempt, the waits between them, and reading the response. A call's own `timeout` overrides it      |
| `maxRetries` | 2                                                                                                                                              |
| `fetch`      | The global `fetch`. Pass your own to send requests through a proxy                                                                             |
| `debug`      | Off. `true` logs each request's method and path and each retry with `console.debug`; a function receives them instead. Search text is left out |

An invalid or unknown option throws a `PawPlacerInputError`, and one removed since 1.x says what replaced it. Every request sends `X-Api-Version: 3.3.0` (`API_VERSION`), and a response that isn't from API version 3 is refused rather than returned in a shape the SDK doesn't expect.

### Retries and idempotency

A call is retried up to `maxRetries` times after a timeout, a network error, or a 408, 429, 500, 502, 503, or 504, all within its `timeout`. Each attempt gets a share of the time left, so one hung attempt can't use up the whole call. The SDK waits as long as `Retry-After` asks; when that wait would run past the `timeout`, it fails at once with the API's error and its `retryAfterMs`.

The SDK generates a random UUID for each write and reuses it on automatic retries. Separate calls get different keys unless you pass the same `idempotencyKey`. Match routine pet edits on `custom_id`. Give each placement or application its own key if a job might submit it again. Any string works: a key with characters outside printable ASCII, such as `"clé ✓"`, is sent percent-encoded as UTF-8 (`cl%C3%A9%20%E2%9C%93`), so the same key always sends the same header. The API keeps keys for 24 hours: a resent key returns the first result instead of saving twice, and the same key with a changed payload answers 409 `idempotency_conflict`. When a write fails with a `PawPlacerConnectionError`, a `PawPlacerResponseValidationError`, or `aborted`, the API may have saved it; retry with the error's `idempotencyKey`, which is set even when the SDK made the key.

### Response metadata and cancelling

`responseMeta(result)` returns the headers of the response a result came from: `requestId`, `apiVersion`, `generatedAt`, `rateLimit`, `idempotencyReplay`, `sampleData`, and `publicOnly`. Every method also takes a `signal` and a `timeout`; a cancelled call rejects with a `PawPlacerError` whose `code` is `aborted`, though a write that was already sent may still be saved:

```ts
import { PawPlacerClient, responseMeta } from "pawplacer-sdk";

const pawplacer = new PawPlacerClient();

const page = await pawplacer.pets.list(
  { search: "Max" },
  { signal: AbortSignal.timeout(5_000) },
);
const meta = responseMeta(page);

console.log(`Request ${meta?.requestId ?? "unknown"}`);
if (meta?.rateLimit) {
  const { remaining, limit } = meta.rateLimit;
  console.log(`${remaining} of ${limit} list requests left this hour`);
}
```

## Rate limits

Per API key, per endpoint, per hour:

| Endpoint                                                       | Requests / hour |
| -------------------------------------------------------------- | --------------- |
| `GET /api/pets`, `GET /api/people`                             | 2,000           |
| `GET /api/pets/{id}`, `GET /api/people/{id}`                   | 5,000           |
| `GET /api/pets/custom-fields`, `GET /api/people/custom-fields` | 1,000           |
| `GET /api/adoption-fees`, `GET /api/contracts`                 | 50              |
| `POST /api/pets`, `PATCH /api/pets/{id}`, `POST /api/people`   | 250             |

A `PATCH` that changes nothing counts as a pet read (5,000 an hour), not a write. The SDK caches nothing, so load fee rules and contracts with your forms, and cache public listings in your own app.

## API reference

| Call                                                                                         | Request                                        |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `pets.list(params?, { signal, timeout })`                                                    | `GET /api/pets`                                |
| `pets.listAll(params?, { signal, timeout })`                                                 | `GET /api/pets`, every page by cursor          |
| `pets.get(idOrCustomId, { includeInternal, publicOnly, signal, timeout })`                   | `GET /api/pets/{idOrCustomId}`                 |
| `pets.create(pet, { idempotencyKey, signal, timeout })`                                      | `POST /api/pets`                               |
| `pets.update(idOrCustomId, changes, { expectedUpdatedAt, idempotencyKey, signal, timeout })` | `PATCH /api/pets/{idOrCustomId}`               |
| `pets.getForm(templateId?, { signal, timeout })`                                             | `GET /api/pets/custom-fields?template=`        |
| `people.list(params?, { signal, timeout })`                                                  | `GET /api/people`                              |
| `people.listAll(params?, { signal, timeout })`                                               | `GET /api/people`, every page by cursor        |
| `people.get(id, { signal, timeout })`                                                        | `GET /api/people/{id}`                         |
| `people.create(person, { idempotencyKey, signal, timeout })`                                 | `POST /api/people`                             |
| `people.getForm(type, { signal, timeout })`                                                  | `GET /api/people/custom-fields?type=`          |
| `adoptionFees.list({ signal, timeout })`                                                     | `GET /api/adoption-fees`                       |
| `contracts.get(type, { signal, timeout })`                                                   | `GET /api/contracts?type=`                     |
| `label(form, key, value)`                                                                    | The text to show for a value, from the form    |
| `responseMeta(result)`                                                                       | The headers of the response `result` came from |

`adoptionFees.list()` returns `AdoptionFeeRule`s. An `age` rule's `adjustment` is the base fee for that age category; a `health`, `sex`, or `size` rule's is a 0-100 percent discount off it. Each rule's `attribute_value` is a pet value, so a `health` rule names `poor`, `good`, or `great`.

Types include `Pet`, `PetInput`, `PetChanges`, `AdoptionContact`, `FosterContact`, `ReclaimContact`, `PetListParams`, `Person`, `PersonCreateResult`, `PersonInput`, `PersonListParams`, `ApplicationInput`, `SurrenderPetInput`, `DescribedSurrenderPet`, `Form`, `PetForm`, `PersonForm`, `FormField`, `FormOption`, `AdoptionFeeRule`, `Contract`, `PaginatedResponse`, `ApiResponseMeta`, `ApiErrorDetail`, and `PawPlacerErrorCode`. The package works with `import` and `require`.

## Upgrade from 1.x

The [3.0.0 changelog](./CHANGELOG.md#300---2026-12-07) maps every 1.x method, option, field, and value to its 3.0 replacement.

## Development

```bash
npm ci
npm run check
```

`npm run check` lints and format-checks with Biome, typechecks the source, tests, and consumer types, runs the tests (including one that starts [`examples/adoption-site.ts`](./examples/adoption-site.ts) against a stub API), builds the package, loads the build with `require` and `import`, and typechecks every TypeScript block in this README and the changelog against the build.

## Support

Report SDK bugs and feature requests in [GitHub issues](https://github.com/pawplacer/sdk/issues). For account, billing, or API key questions, email [contact@pawplacer.com](mailto:contact@pawplacer.com). Report security issues privately as [SECURITY.md](./SECURITY.md) describes. The [SDK guide](https://www.pawplacer.com/docs/integrations/sdk) and [OpenAPI spec](https://www.pawplacer.com/openapi/public-api.yaml) are on pawplacer.com.

## License

[MIT](./LICENSE)
