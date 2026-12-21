# PawPlacer SDK changelog

## [3.3.0]

Pass `prescreen: true` with a name and email to create a pending adopter, foster or volunteer. Use **Send full application** in PawPlacer to collect the remaining answers on that profile.

Submit a general adoption or foster application with `application: { pet_ids: [] }`. The example adoption site now accepts applications when pet selection is off.

## [3.2.0]

Read and update individual compatibility and house training answers, current shots and declaw status on enabled pet forms. Use `true`, `false` or `null`. The `good_with` and `bad_with` lists are deprecated for standard answers. They still work for shelter-specific choices. Writing either list replaces the entire list. The new temperament choices are `confident`, `foodMotivated` and `resilient`.

See [listing answers](README.md#listing-answers).

## [3.1.0] - 2026-12-12

Record an adoption, assign a foster or return a pet to its owner with `pets.create` or `pets.update`. The same fields work when you create a pet on a surrender.

- Pass `adopter.id` to use a saved adopter, or send `adopter.name` and `adopter.email` to create one.
- Check `person_field` and `person_required` on each status option to decide what to ask. Use `placementContactErrors` to show mistakes before you submit the form.
- Older forms can still use `adopter`, `foster` and `reclaim_owner` for text and other answers.

See the [placement examples](README.md#record-a-placement).

## [3.0.0] - 2026-12-07

3.0.0 follows 1.x. Versions 2.0.0 through 2.3.1 were preview releases and are deprecated on npm. This entry lists every change from 1.x. It needs Node.js 22.12 or newer, has no dependencies, and runs only on a server.

### Upgrade from 1.x

| 1.x                                                                                   | 3.0                                                                                       |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `client.getPetById(id)`, `pets.getById(id)`                                           | `pets.get(idOrCustomId)`                                                                  |
| `client.findPets(filter, limit)`, `pets.findMany(params, limit)`                      | `(await pets.list({ ...params, limit })).data`, or `pets.listAll(params)` for every page  |
| `pets.search(query)`, `pets.getByStatus(status)`                                      | `pets.list({ search })`, `pets.list({ status })`                                          |
| `updated_since` in list params                                                        | `updatedSince`                                                                            |
| `people.get(id, type)`, `people.getById(id, type)`                                    | `people.get(id)`                                                                          |
| `people.findMany(params, limit)`                                                      | `people.list(params)`, with `type` optional, or `people.listAll(params)`                  |
| `pets.getCustomFields()`, `people.getCustomFields(type)`                              | `(await pets.getForm()).fields`, `(await people.getForm(type)).fields`                    |
| A pet's ID or `custom_id` to get the form that pet uses                               | `pets.getForm(pet.template_id)`                                                           |
| `adoptionFees.get()`, which returned `{ fees }`                                       | `adoptionFees.list()`, which returns the rules as an array                                |
| `attribute_type: "gender"` on a fee rule                                              | `attribute_type: "sex"`                                                                   |
| `sick`, `healthy` on a health fee rule                                                | One rule per pet health: `poor` for `sick`, `good` and `great` for `healthy`              |
| `custom_field_data.<key>` on pets and people                                          | `<key>`: workspace fields are plain keys                                                  |
| `show_public`, `is_published`                                                         | `visible_to_adopters`                                                                     |
| `image_urls`                                                                          | `photos`                                                                                  |
| `image_url`                                                                           | Removed: `photos[0]` is the main photo                                                    |
| `breeds`, `colors`                                                                    | `breed`, `color`                                                                          |
| `age_birthday`                                                                        | `birthday`                                                                                |
| `global_adoption_fee`                                                                 | Removed: `adoption_fee` reads as the fee from your rules when the pet has none            |
| `adopted_on`                                                                          | Removed: `outcome_date` is the adoption date                                              |
| `primary_veterinarian` (a name)                                                       | Removed: `primary_veterinarian_id`, whose option in the form gives the name               |
| `custom_status_id`                                                                    | `status`: the status key                                                                  |
| `microchip_id` on every read                                                          | Internal-only: read it with `pets.get(id, { includeInternal: true })`                     |
| Values such as `xSmall`, `youngest`, `firstTimeOwners`, and `medicalTreatment`        | Snake_case keys such as `x_small`, `baby`, `first_time_owners`, and `medical_treatment`   |
| `""` for an unset text or choice                                                      | `null`                                                                                    |
| `age_years`, `age_months` as strings                                                  | Whole numbers                                                                             |
| `field_key`, `field_type`, `sync_to_column`, `hidden`, `internal_only` on form fields | `key`, `type`, `internal`; hidden fields are left out                                     |
| `PersonListResponse.type`                                                             | Removed: each person has its own `type`                                                   |
| `client.lastResponseMeta`                                                             | `responseMeta(result)`, which belongs to that result even when calls run at the same time |
| `rateLimit.retryAfter` (seconds)                                                      | `rateLimit.retryAfterMs` (milliseconds)                                                   |
| `error.apiError`                                                                      | `error.details`, `error.hint`, and `error.docs` on `PawPlacerApiError`                    |
| `retryLimit`                                                                          | `maxRetries`                                                                              |
| `retryBackoffLimit`                                                                   | Removed: `timeout` covers the whole call, retries included, and the SDK picks the backoff |
| `retry`, `idempotencyKey: false` on writes                                            | Removed: every write sends an idempotency key and retries safely                          |
| `cache`, `forceRefresh`, `invalidateCache()`, `cacheStats()`                          | Removed: every call reads from the API                                                    |
| `allowBrowser`                                                                        | Removed: the SDK refuses to run in a browser                                              |
| `CreateOptions`, `CreatePetOptions`, `CreatePersonOptions`                            | `WriteOptions`                                                                            |
| `PetCreateInput`, `Partial<PetCreateInput>` for updates, `PersonCreateInput`          | `PetInput`, `PetChanges`, `PersonInput`                                                   |
| `PersonApplicationCreateInput`, `SurrenderPetCreateInput`                             | `ApplicationInput`, `SurrenderPetInput`                                                   |
| `PetListResponse`, `PersonListResponse`                                               | `PaginatedResponse<Pet>`, `PaginatedResponse<Person>`                                     |
| `CustomField`, `PetCustomField`, `PersonCustomField`                                  | `FormField`, with `FormOption` for its options                                            |
| `PetCustomFieldsResponse`, `PersonCustomFieldsResponse`                               | `PetForm`, `PersonForm`                                                                   |
| `PetHealthStatus`                                                                     | `PetHealth`                                                                               |
| `PersonCreateStatus`                                                                  | `AdopterCreateStatus` for adopters, `PersonStatus` for other types                        |
| `ContractType`                                                                        | `PersonType`                                                                              |
| `AdoptionFeeEntry`, `ContractResponse`                                                | `AdoptionFeeRule`, `Contract`                                                             |
| Catching ky's `HTTPError`, `NetworkError`, or `TimeoutError`                          | Catch `PawPlacerError`                                                                    |
| A plain `Error` for invalid input                                                     | `PawPlacerInputError`                                                                     |
| An `AbortError` for a cancelled call                                                  | A `PawPlacerError` with `code` `aborted`                                                  |

The exports `RequestManager`, `CacheManager`, `KyRequestOptions`, `RequestOptions`, `RequestCacheOptions`, `CacheSettings`, `CachePolicy`, `CacheSnapshot`, `CacheMetrics`, `AdoptionFeesResponse`, `ApiError`, the `validate*` helpers, `normalizeApiError`, `throwApiError`, and `throwIfApiError` are gone. `PetsApi`, `PeopleApi`, `AdoptionFeesApi`, and `ContractsApi` are exported as types only, and the client's `pets`, `people`, `adoptionFees`, and `contracts` properties are read-only.

### Records

- Every field is one key in one shape, the same in a read and a write, and workspace fields are plain keys beside the built-in ones. `Pet` and `Person` type the built-in keys and accept any other key.
- `pets.update` applies only the keys whose value differs from the pet's, so you can send back a pet you read with one field changed. An unchanged record changes nothing, and read-only keys are ignored.
- Choice values are stable snake_case keys, the same in and out, and the form gives each one's label. `label(form, key, value)` turns a value into the text to show, lists and yes/no included.
- Unset text, dates, and choices are `null`, and unset lists are `[]`. `spayed` is `true`, `false`, or `null`.
- A pet saved before `name`, `species`, `sex`, `age_category`, and `status` were required reads `null` for them, and the types say so. Sending that `null` back unchanged is fine.
- Fields a form hides are left out of the record, and internal-only fields come back only with `includeInternal`, so the types mark form fields optional.
- `Person` is a union on `type`: check it to reach `capacity` (fosters) or `skills`, `interests`, `preferred_roles`, and `languages` (volunteers). `people.create` returns a `PersonCreateResult`, which adds the `application` or surrender `pet_ids` the request created.
- `custom_id` is always returned. `birthday_estimated` says whether `birthday` was worked out from an age, and `age_years`/`age_months` set an estimated birthday unless the write includes `birthday`.
- The SDK checks each response's known keys, including the fixed value lists for species, sex, age category, size, health, person status, and form field type.

### Pets

- `pets.list(params?, options?)` filters by `status` and `species` (one value or several), `search`, `updatedSince` (a `Date` or ISO string), and `publicOnly`. Each page has `nextCursor`; pass it as `cursor` for the next page, or use `offset` for page numbers. `pets.listAll` goes through every page by cursor, so pets added or changed while it runs can't make it skip or repeat one.
- `publicOnly` on `pets.list` and `pets.get` keeps to the pets your adoption pages list: a public status, Visible to adopters on, and not sample data. The filter runs in the API, so `total` and paging count only those pets, `pets.get` answers 404 `pet_not_found` for any other pet, and the SDK throws if the API didn't apply it. It filters pets, not fields.
- `pets.get` and `pets.update` take the pet's UUID or your `custom_id`. `pets.get(id, { includeInternal: true })` adds internal-only fields for a key with **Read internal pet fields**.
- `pets.create` needs `name`, `species`, `sex`, `age_category`, and `status`, plus whatever the pet form marks required; the API names anything missing or unknown. New pets start hidden from adopters. A status with the Adopted role is refused.
- `pets.update(id, changes, { expectedUpdatedAt })` saves only if the pet hasn't changed since you read it (to the millisecond; a `Date` works); otherwise it throws `PawPlacerStaleUpdateError` with `currentUpdatedAt`. `null` clears any optional field. An update that changes nothing counts as a pet read against your rate limit.
- `pets.getForm()` returns the workspace name and the default pet form's fields in display order, each with `key`, `label`, `type`, `required`, `options`, `options_by_species`, `section`, `help_text`, `placeholder`, and `internal`. `pets.getForm(pet.template_id)` returns the form a pet uses. The status field lists every status and marks those a write can't set `settable: false`, and the vet field lists your vets.
- `adoptionFees.list()` returns `AdoptionFeeRule`s: an `age` rule's `adjustment` is the base fee, and a `health`, `sex`, or `size` rule's is a 0-100 percent discount. Each rule's `attribute_value` is a pet value, so a `health` rule names `poor`, `good`, or `great`.

### People

- `people.list` lists every type unless you pass `type`, and takes several types or statuses. `people.get(id)` finds a person of any type.
- `people.create` takes `tags`, `status_change_notes`, workspace fields, and the volunteer fields, and needs every field the type's form marks required (every default form requires `email`). `PersonInput` is a union on `type`, so the types allow an `application` only for adopters and fosters, `pets` only for surrenders, and only the statuses each type can start with.
- An adopter or foster `application` creates the pending person and the application in one request. Send the form's `template_id`; a changed form answers 409 `form_changed`. Any string works as the idempotency key: the API derives the application from it.
- A surrender's `pets` links existing pets by `pet_id`, creates new ones with `create`, or describes pets for staff to review, in the same transaction.
- `people.getForm(type)` returns the type's fields and, for adopters and fosters, the application settings.

### Writes

- Every create and update sends an `Idempotency-Key` (a random UUID unless you pass `idempotencyKey`), so retries never save twice. Any string works as a key: one with characters outside printable ASCII is sent percent-encoded as UTF-8. A failed or cancelled write's error has the `idempotencyKey` to retry with. The API keeps keys for 24 hours.
- The SDK checks what it can without the form before sending: argument and option names, list params, the required pet fields on create, and a person's `type`. The API checks every field against the form and refuses unknown keys instead of dropping them.

### Errors

Every error is a `PawPlacerError` with a stable `code` (typed as `PawPlacerErrorCode`), a `retryable` flag, and the `requestId` when the API answered:

- `PawPlacerApiError` for a non-2xx response, with `status`, `details` (each refused `field` and its `error`), `hint`, `docs`, and `retryAfterMs`. Without an error code from the API, `code` is `http_<status>`.
- `PawPlacerStaleUpdateError` when a guarded update finds the pet changed.
- `PawPlacerConnectionError` (`network_error`, `timeout`) when the API can't be reached, doesn't answer in time, or drops the connection.
- `PawPlacerResponseValidationError` (`invalid_response`) for a 2xx body that isn't JSON or isn't the expected shape, or a response that isn't from API version 3.
- `PawPlacerInputError` (`invalid_input`, `api_key_required`, `invalid_api_key`, `invalid_api_url`, `browser_not_allowed`) before anything is sent, including for a header value HTTP can't carry, such as an `expectedUpdatedAt` with a line break. An option removed since 1.x says what replaced it.
- A `PawPlacerError` with `code` `aborted` when the call's `signal` is aborted; `cause` is the signal's reason.

### Requests

- Requests use the runtime's `fetch`; pass your own as the `fetch` option to go through a proxy.
- Every request sends `X-Api-Version: 3.0.0` (`API_VERSION`), and a response that isn't from API version 3 is refused instead of returning shapes the SDK doesn't expect.
- `timeout` is the time a whole call may take: every attempt, the waits between them, and reading the response (default 30 seconds). `maxRetries` sets the retries after a timeout, a network error, or a 408, 429, 500, 502, 503, or 504 (default 2), and each attempt gets a share of the time left, so a hung attempt is retried. A `Retry-After` longer than the time left fails at once with the API's error and `retryAfterMs`.
- `responseMeta(result)` returns the request ID, API version, generation time, rate limit, idempotency replay, sample-data state, and whether `publicOnly` was applied, for the response a result came from.
- Every call takes a `signal` to cancel it and its own `timeout`.
- The client reads `PAWPLACER_API_KEY` and `PAWPLACER_API_URL`, checks its options when created, needs https (http only for `localhost`, `127.0.0.1`, and `[::1]`), and refuses to run in a browser or a Web Worker. It runs on Node.js (test environments such as jsdom included), Bun, Deno, Vercel Edge, and Cloudflare Workers. `debug` takes `true` or a function that receives the logs, and leaves search text out.
- The fixed value lists are exported: `PET_SPECIES`, `PET_SEXES`, `PET_AGE_CATEGORIES`, `PET_SIZES`, `PET_HEALTH`, `PET_COMPATIBILITIES`, `PET_TEMPERAMENTS`, `PERSON_TYPES`, `PERSON_STATUSES`, `SURRENDER_URGENCIES`, and `FORM_FIELD_TYPES`.
- The ESM build has its own type declarations, and `pawplacer-sdk/package.json` can be imported.

## [1.6.2] - 2026-11-25

- API errors expose the response's message, code, status, and request ID through `PawPlacerApiError`.

## [1.6.1] - 2026-08-12

- Documented the per-key hourly limits. List reads allow 2,000 requests, single-record reads 5,000, metadata reads 50, and writes 250.

## [1.6.0] - 2026-08-11

- Submit adopter and foster applications through `people.create` with pet IDs and accepted terms.
- Custom-field responses include template, section, order, placeholder, and synced-column metadata.
- CommonJS consumers can use the request types with NodeNext module resolution.

## [1.5.0] - 2026-06-12

- Added `pets.update(idOrCustomId, payload, options?)` for partial pet updates.
- `people.create` accepts `pending`, `active`, `training`, and `inactive` as initial statuses. Removed `status_change_notes` from the create input.

## [1.4.0] - 2026-05-31

- Added surrender and volunteer records to the People API, including pet intake items on surrender creates.
- Create requests validate fees, custom fields, capacity, and surrender pet data before sending a request.
- Deprecated duplicate resource aliases.

## [1.3.1] - 2026-05-02

- Custom-field responses include `hidden` and `internal_only` metadata when available.

## [1.3.0] - 2026-04-10

- Added `people`, `adoptionFees`, and `contracts` resources.
- Pet responses include the resolved `global_adoption_fee`.
- Exported resource types, shared custom-field and create types, and `throwIfApiError`.

## [1.2.0] - 2026-03-15

- Pass `{ idempotencyKey }` to `pets.create` to retry transient failures safely. Keys are valid for 24 hours.
- Added `lastResponseMeta` with the request ID, rate limits, API version, and idempotency replay status.
- Added `PawPlacerApiError` with `code`, `requestId`, and `apiError`.
- Added conditional GETs using ETags and `CacheManager.peek(key)`.

## [1.1.0] - 2026-02-17

- Expanded pet response types and added `tags` and `pets.list` filtering by `updated_since`.
- Published the OpenAPI 3.1 specification and added the development-only `allowBrowser` option.
- Normalized API errors and added `is_published` as an alias for `show_public`.
- Limited request deduplication to GETs and normalized the API base URL.

## [1.0.1] - 2026-02-16

- Updated package metadata and examples.

## [1.0.0] - 2026-02-15

- First stable PawPlacer SDK release.
