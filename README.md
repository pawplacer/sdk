# PawPlacer SDK

TypeScript/JavaScript client for the PawPlacer API. Runs on the server (Node 22.12 or newer).

Upgrading from 1.x? See the [2.0.0 changelog](./CHANGELOG.md#200---2026-11-25).

## Install

```bash
npm install pawplacer-sdk
```

## Setup

Create an API key in PawPlacer under **Settings > SDK/API**. Use a `read` key for websites and dashboards, and a separate `write` key for jobs that create or update records.

Put the key in `PAWPLACER_API_KEY` on your server and create one client per process:

```typescript
import { PawPlacerClient } from "pawplacer-sdk";

export const pawplacer = new PawPlacerClient();
```

Pass `apiKey` if the key lives somewhere else. The client throws if it's constructed in a browser, because that would expose your key. Browser code should call your own backend route instead (see [examples](#examples)).

## Pets

### List

```typescript
const result = await pawplacer.pets.list({
  status: "available",
  species: "dog",
  limit: 12,
});

result.data; // Pet[]
result.total; // matching pets across all pages
result.hasMore; // true if there's another page
```

Filters: `status`, `species`, `search` (name, breed, and description), `updated_since` (ISO-8601), `limit` (1-100, default 20), and `offset`. Pets come back newest first.

`pets.list` and `pets.get` return every pet that isn't deleted, including private ones (`show_public: false`). Filter before showing pets on a public site.

To go through every page, use `listAll`. Its `limit` is the page size (default 100), not a cap on the total:

```typescript
for await (const pet of pawplacer.pets.listAll({ status: "available" })) {
  console.log(pet.name);
}
```

A pet's `status` comes back as its display label, such as `"Available"` or `"Medical Treatment"`. Filters and writes accept either the name (`"available"`) or the label.

### Get

```typescript
const pet = await pawplacer.pets.get("550e8400-e29b-41d4-a716-446655440001");
const sameShelterPet = await pawplacer.pets.get("DOG-2026-001");
```

`get` takes the PawPlacer pet UUID or the `custom_id` you assigned.

### Create

```typescript
const pet = await pawplacer.pets.create({
  name: "Max",
  species: "dog",
  age_category: "young",
  sex: "male",
  status: "available",
});
```

Those five fields are always required. The workspace's pet form can require more, and `pets.getForm()` lists them: every field it reports as `required` that isn't `hidden` must be sent too (see [Pet form](#pet-form)). The API names any that are missing. Everything else is optional: `size`, `health`, `breed`, `color`, `description`, `adoption_fee`, `good_with`, `temperaments`, `image_urls`, `custom_id`, `alternative_names`, `tags`, `hold_until`, `custom_field_data`, and so on. See `PetCreateInput` for the full list.

`tags` takes labels from the workspace's pet tags, which the Tags field in `pets.getForm()` lists as its `options`. An unknown label is refused. `hold_until` is the date a hold ends; it's only accepted while the status is Hold or Stray, so send that status in the same request when you change it.

`status` must be one of the workspace's active statuses, by name, label, or UUID; `pets.getForm()` lists them. A pet can't be given a status with the Adopted role through the API: record the adoption in PawPlacer. New pets start private: set `show_public: true` to list them publicly.

`preparePetCreate(input)` returns the exact body `create` would send, with required fields checked and values trimmed, without making a request. Use it to preview or log a pet before saving it.

### Update

```typescript
const updated = await pawplacer.pets.update("DOG-2026-001", {
  description: "Loves long walks",
  image_urls: ["https://example.com/max.jpg"],
});
```

Pass the pet UUID or the `custom_id` you assigned. Send only the fields you want to change.

To clear a field, send an empty value: `[]` for lists like `image_urls` or `special_needs`, and `""` for text like `description`, `weight`, `intake_date`, or `adoption_fee`. `null` doesn't clear a field: the SDK leaves it out of the request. Fields the pet form requires can't be cleared, and neither can `health`, `size`, `age_years`, or `age_months`. `custom_field_data` is merged into the existing data, so keys you leave out are kept.

#### Don't overwrite newer edits

Staff can edit a pet in PawPlacer while your code is working on it. Pass the `updated_at` from your last read as `expectedUpdatedAt`, and the update is saved only if the pet hasn't changed since:

```typescript
import { PawPlacerStaleUpdateError } from "pawplacer-sdk";

const pet = await pawplacer.pets.get(petId);

try {
  const updated = await pawplacer.pets.update(
    pet.id,
    { description: proposedDescription },
    { expectedUpdatedAt: pet.updated_at },
  );
  // keep updated.updated_at for the next update
} catch (error) {
  if (error instanceof PawPlacerStaleUpdateError) {
    error.currentUpdatedAt; // the pet's updated_at now
    // read the pet again, reapply your change, and retry
  } else {
    throw error;
  }
}
```

Pass `updated_at` exactly as the API returned it; the match is to the microsecond. A stale update changes nothing, isn't retried, and clears the SDK's cached copies of pets so the next `pets.get` reads the current version. Any change to the pet moves `updated_at`, including automated ones such as a status change when an adoption completes. Without `expectedUpdatedAt`, updates save as before.

### Pet form

```typescript
const { workspace, statuses, supported_species, fields } = await pawplacer.pets.getForm();
```

The form has the workspace name, its active statuses, the species it supports, and every field on its pet form, including standard fields. A field with `sync_to_column` is a standard pet field: send it under that name (`age` is `age_category`). For any other field, use its `field_key` as the key in `custom_field_data`. A create must answer every field marked `required` that isn't `hidden`; the form's Status field is `status`. Alternative names, hold until, and tags are never required through the API, and the form reports them that way. Public forms should leave out fields marked `hidden` or `internal_only`.

To edit an existing pet, pass its UUID or `custom_id`:

```typescript
const form = await pawplacer.pets.getForm("DOG-2026-001");
form.record; // { id, species, updated_at }
```

That returns the form assigned to the pet, plus its UUID, species, and `updated_at`. Pass the `updated_at` as `expectedUpdatedAt` when you call `pets.update()`. This call is never cached and counts toward the 50 an hour form limit, so in a sync job take `updated_at` from `pets.get` instead.

A pet's `weight` comes back as display text, such as `45lbs` or `small`.

Ordinary pet responses omit internal answers. To read them, use an API key with **Read
internal pet fields** enabled in **Settings > SDK/API**.

```typescript
const pet = await pawplacer.pets.get(petId, { includeInternal: true });
const staffAnswers = pet.internal_custom_field_data;
```

The SDK fetches internal answers from the API on every request. Keep staff
answers within your trusted integration.

## People

People are adopters, fosters, surrenders, and volunteers. Every call takes a `type`: `"adopter"`, `"foster"`, `"surrender"`, or `"volunteer"`.

### List and get

```typescript
const adopters = await pawplacer.people.list({
  type: "adopter",
  status: "active",
  limit: 25,
});

const foster = await pawplacer.people.get("person-uuid", "foster");
```

`list` takes the same filters as pets (minus `species`), and `listAll` works the same way.

### Create

```typescript
const { fields } = await pawplacer.people.getForm("volunteer");
const shift = fields.find((field) => field.label === "Preferred shift");

const volunteer = await pawplacer.people.create({
  type: "volunteer",
  name: "Val Volunteer",
  email: "val@example.com",
  skills: ["dog walking"],
  ...(shift && { custom_field_data: { [shift.field_key]: "Saturday" } }),
});
```

Only `type` and `name` are required. The keys in `custom_field_data` are the `field_key` values from `people.getForm(type)`, which are usually UUIDs. `tags` takes labels from the workspace's tags for that type, which the Tags field lists as its `options`; it can't be sent with an `application`. On create, the SDK types allow `status` to be `pending`, `active`, `training` (not for adopters), or `inactive`. The default is `pending`.

### Adoption and foster applications

To accept applications on your own site:

1. Load `people.getForm(type)`. Its `application` settings tell you whether the form is enabled, whether it lets applicants choose pets, and how many pets they can choose. If `enabled` or `pet_selection_enabled` is false, the API refuses applications for that type.
2. If `terms_required` is true, load `contracts.get(type)`, display the terms, and collect acceptance.
3. Send the rendered form's `template_id` with `people.create`. PawPlacer returns `409 form_changed` if the default template was replaced. Reload the form before asking the applicant to submit again.

```typescript
const form = await pawplacer.people.getForm("adopter");
const settings = form.application;
if (!settings?.enabled || !settings.pet_selection_enabled) {
  throw new Error("This rescue isn't taking adoption applications through the API");
}

const applicant = await pawplacer.people.create(
  {
    type: "adopter",
    name: "Jane Smith",
    email: "jane@example.com",
    custom_field_data: answers,
    application: {
      pet_ids: ["550e8400-e29b-41d4-a716-446655440001"],
      template_id: settings.template_id,
      ...(settings.terms_required && { terms_accepted: accepted }),
    },
  },
  { idempotencyKey: submissionId },
);

applicant.status; // "pending"
applicant.application?.id;
```

Use the form's `max_pets` limit, capped at five. It needs a UUID idempotency key. The SDK generates one if you don't pass it, but generating `submissionId` with `crypto.randomUUID()` when the form loads (and reusing it if the submit is retried) prevents duplicate applications.

### Surrenders

Link existing pets when creating a surrender:

```typescript
await pawplacer.people.create(
  {
    type: "surrender",
    name: "Sam Surrender",
    email: "sam@example.com",
    pets: [
      { pet_id: petId, reason: "Moving", urgency: "high" },
    ],
  },
  { idempotencyKey: `surrender:${intakeId}` },
);
```

Use `{ create: petInput }` in place of `{ pet_id: petId }` to create a new
pet. The surrender, new pets, and links save together. The response's
`pet_ids` lists the registered pets in submission order. Reuse the same
idempotency key when retrying.

## Adoption fees and contracts

```typescript
const fees = await pawplacer.adoptionFees.get();
// [{ species, attribute_type, attribute_value, adjustment }, ...]

const contract = await pawplacer.contracts.get("adopter");
contract.content; // markdown
contract.updated_at; // ISO-8601 or null
```

When an account has fee rules and a pet has no fee of its own, the pet's `global_adoption_fee` holds the computed fee.

## Writes, retries, and idempotency

Every `create` and `update` sends an `Idempotency-Key` header with a random UUID. That lets the SDK safely retry a write that timed out or got a 5xx or 429.

For jobs that might run again (a nightly sync, a queue worker), pass a key tied to your own record. A replay then returns the original result instead of writing twice:

```typescript
await pawplacer.pets.create(pet, { idempotencyKey: `pet-sync:${externalId}` });

pawplacer.lastResponseMeta.idempotencyReplay; // true if this was a replay
```

Reusing a key with a different payload returns a 409. Pass `{ idempotencyKey: false }` to send no key; the write is then not retried. To turn off retries everywhere, set `retryLimit: 0` on the client.

GETs and keyed writes are retried up to `retryLimit` times (default 2) within
`totalTimeout`, which covers attempts and retry waits. If a rate-limit response
requires a wait beyond the remaining budget, the SDK throws a
`PawPlacerApiError` with `retryAfterMs`.

## Sample data

New PawPlacer workspaces can start with sample pets and people. Your account's API keys work while sample data is active, and responses include those sample records alongside any real ones. Partner keys are refused with 403 `sample_workspace_unavailable` until the sample data is gone. Use that to try the API, but don't point a website or sync job at it until you've chosen to keep the sample data or start fresh in **Settings > Danger Zone**.

You can check from code:

```typescript
const result = await pawplacer.pets.list();

pawplacer.lastResponseMeta.sampleData; // true while sample data is active
result.data.filter((pet) => !pet.is_sample); // just the real pets
```

Sample people don't have a per-record flag, so use `lastResponseMeta.sampleData` to decide whether to trust people data.

## Errors

```typescript
import {
  PawPlacerApiError,
  PawPlacerResponseValidationError,
} from "pawplacer-sdk";

try {
  await pawplacer.pets.update(id, { status: "avaliable" });
} catch (error) {
  if (error instanceof PawPlacerApiError) {
    error.status; // 400
    error.code; // "validation_failed"
    error.message; // from the API, naming the problem: 'Validation failed: Unknown status "avaliable": ...'
    error.requestId; // include this when contacting support
    error.apiError.details; // field-level problems, when there are any
  } else if (error instanceof PawPlacerResponseValidationError) {
    error.payload; // a 2xx response the SDK didn't recognize
  }
}
```

Every non-2xx response throws `PawPlacerApiError`. If the response has no PawPlacer error body (a gateway error, for example), `code` is `http_<status>`. Network failures and timeouts throw ky's `NetworkError` or `TimeoutError`; check `error.name` for those, since the SDK doesn't export them.

Invalid input, such as a missing required field, throws a plain `Error` before any request is sent.

| Status | Usually means |
| ------ | ------------- |
| 400 | Invalid payload or query |
| 401 | Missing or invalid API key |
| 403 | The key's scope doesn't allow this (for example, a `read` key on a write) |
| 404 | Not found |
| 409 | Idempotency key reused with a different payload, or the application form changed |
| 412 | The pet changed after the `expectedUpdatedAt` you sent. Thrown as `PawPlacerStaleUpdateError` |
| 422 | A status with the Adopted role, an application pet that can't be selected, or a split bonded pair |
| 429 | Rate limited. Use `PawPlacerApiError.retryAfterMs` when present to schedule a retry. |

## Caching

GET responses are cached in memory, per process. The SDK follows the API's `Cache-Control` header. Today that means a response is reused for 60 seconds, then served for up to 5 more minutes while it's refreshed in the background. Refreshes send `If-None-Match`, so unchanged data comes back as a small 304.

If a refresh fails because of a network error, a timeout, a 408 or 429, or a 5xx, the cached response is still served until those 5 minutes are up. Any other API error, such as a 401, 403, or 404, drops the cached response at once, so a revoked key or a deleted pet stops returning data.

Creates clear the cached lists they affect. A pet update, and a surrender that links or creates pets, also clears every cached pet, so a pet read by its `custom_id` is fetched again. Reads return copies, so changing a result never changes what the cache serves next.

```typescript
const pawplacer = new PawPlacerClient({
  cache: {
    ttlSeconds: 300, // reuse cacheable responses for 5 minutes instead of 60 seconds
    maxSize: 1000, // max cached responses (default 1000)
  },
});

await pawplacer.pets.get(id, { forceRefresh: true }); // skip the cache once
pawplacer.invalidateCache("pets:list:"); // keys containing this string
pawplacer.invalidateCache(/^people:/); // or matching a regex
pawplacer.clearCache();
pawplacer.cacheStats(); // { hits, misses, refreshes, size, maxSize }
```

With `ttlSeconds: 0`, every read within the API's stale window (5 minutes) returns the previous response and starts a refresh, so reads run one fetch behind. Use `forceRefresh` or turn the cache off with `cache: { enabled: false }` when a read must be current.

Cache keys are `pets:list:<query>`, `pets:get:<idOrCustomId>`, `pets:form`, `people:list:<query>`, `people:get:<type>:<id>`, `people:form:<type>`, `adoption-fees`, and `contracts:<type>`.

## Rate limits

Limits are per API key, per endpoint, per hour:

| Endpoint | Requests / hour |
| -------- | --------------- |
| `GET /api/pets`, `GET /api/people` | 2,000 |
| `GET /api/pets/{id}`, `GET /api/people/{id}` | 5,000 |
| `GET /api/pets/custom-fields`, `GET /api/people/custom-fields` | 50 |
| `GET /api/adoption-fees`, `GET /api/contracts` | 50 |
| `POST /api/pets`, `PATCH /api/pets/{id}`, `POST /api/people` | 250 |

Cache hits don't count. 304 revalidations do. Current usage is on `pawplacer.lastResponseMeta.rateLimit`:

```typescript
await pawplacer.pets.list();
pawplacer.lastResponseMeta.rateLimit; // { limit, remaining, reset }
pawplacer.lastResponseMeta.requestId;
```

`lastResponseMeta` reflects the most recent network response, so read it right after the call you care about.

## Configuration

```typescript
const pawplacer = new PawPlacerClient({
  apiKey: process.env.PAWPLACER_API_KEY, // default
  apiUrl: "https://www.pawplacer.com", // default
  timeout: 10_000, // ms per attempt
  totalTimeout: 30_000, // ms across attempts and retry waits
  retryLimit: 2,
  retryBackoffLimit: 3000, // max calculated backoff in ms
  debug: false, // log requests and retries with console.debug
  allowBrowser: false, // local testing only; exposes your key
  cache: { enabled: true, ttlSeconds: undefined, maxSize: 1000 },
});
```

If you set `timeout` above 30 seconds and leave out `totalTimeout`, the budget grows to match it.

## API reference

| Method | Request |
| ------ | ------- |
| `pets.list(params?)` | `GET /api/pets` |
| `pets.listAll(params?)` | `GET /api/pets`, every page |
| `pets.get(idOrCustomId, options?)` | `GET /api/pets/{idOrCustomId}`, with `include_internal=true` when requested |
| `pets.create(input, options?)` | `POST /api/pets` |
| `pets.update(idOrCustomId, input, options?)` | `PATCH /api/pets/{idOrCustomId}` |
| `pets.getForm(idOrCustomId?)` | `GET /api/pets/custom-fields`, with `pet=` when given |
| `people.list(params)` | `GET /api/people?type=` |
| `people.listAll(params)` | `GET /api/people?type=`, every page |
| `people.get(id, type, options?)` | `GET /api/people/{id}?type=` |
| `people.create(input, options?)` | `POST /api/people` |
| `people.getForm(type)` | `GET /api/people/custom-fields?type=` |
| `adoptionFees.get()` | `GET /api/adoption-fees` |
| `contracts.get(type)` | `GET /api/contracts?type=` |

All request and response types are exported, for example `Pet`, `PetCreateInput`, `PetUpdateInput`, `PetListParams`, `PetForm`, `Person`, `PersonCreateInput`, `PersonForm`, `FormField`, `WriteOptions`, and `ApiResponseMeta`.

The fixed value lists are exported too, for building pickers: `PET_SPECIES`, `PET_AGE_CATEGORIES`, `PET_SEXES`, `PET_SIZES`, `PET_HEALTH_STATUSES`, `PET_COMPATIBILITIES`, `PET_TEMPERAMENTS`, `PERSON_TYPES`, `PERSON_STATUSES`, `PERSON_CREATE_STATUSES`, and `SURRENDER_URGENCIES`. Pet statuses are per workspace, so read them from `pets.getForm()`.

## Examples

- [`basic-usage.ts`](./examples/basic-usage.ts): reads, paging, syncing pets from another system, applications, surrenders, and error handling.
- [`next-app-router.ts`](./examples/next-app-router.ts): a server-side helper for a Next.js staff dashboard. Call it after verifying that the viewer belongs to the workspace. For an adopter-facing site, link to the workspace’s public PawPlacer profile.
- [`react-vite-server-reference.ts`](./examples/react-vite-server-reference.ts) and [`react-vite-client-reference.ts`](./examples/react-vite-client-reference.ts): a backend route that uses the SDK, and the browser code that calls it.
- [`commonjs-reference.cjs`](./examples/commonjs-reference.cjs): `require` usage.

## More

- [SDK docs](https://www.pawplacer.com/docs/integrations/sdk)
- [Developer API overview](https://www.pawplacer.com/docs/integrations/developer-api)
- [OpenAPI spec](https://www.pawplacer.com/openapi/public-api-v1.yaml)
