# PawPlacer SDK changelog

## [2.3.1] - 2026-12-07

- `size` is optional. A pet create needs `name`, `species`, `age_category`, `sex`, and `status`, plus whatever the workspace's pet form marks required. The API names any that are missing.
- A pet update that sends a blank `name`, `species`, `age_category`, `sex`, or `status` throws `Pet required fields can't be cleared` instead of silently leaving the field out.
- A pet form's `record.updated_at` is typed `string`, so it can go straight into `expectedUpdatedAt`. `FormField.options` is typed `string[] | null` and checked.
- `people.list` accepts any status read from a person.
- Pets take `alternative_names`, `hold_until`, and `tags` on create and update, and responses include `alternative_names`. People take `tags` on create. Tags are labels from the workspace's tag list, which a form's Tags field returns as its `options`.

### Fixed

- Results served from the cache are copies. Changing a returned pet no longer changes what the next read returns.
- A surrender that links an existing pet clears the cached pets, so the next `pets.get` sees the new `updated_at` and a guarded update doesn't fail as stale.
- `people.list` no longer returns the raw `people` array next to `data`.
- `lastResponseMeta.rateLimit.retryAfter` reads an HTTP-date `Retry-After`, like `PawPlacerApiError.retryAfterMs`.

## [2.3.0] - 2026-12-07

- `pets.get` takes a pet's `custom_id` as well as its UUID, like `pets.update`. A pet update now clears every cached pet, so a pet read by its `custom_id` is fetched again.
- `pets.getForm(idOrCustomId)` loads the form assigned to an existing pet. It replaces `pets.getForm({ petIdentifier })`.
- A pet form's `workspace`, `statuses`, and `supported_species` are always present.
- The fixed value lists are exported: `PET_SPECIES`, `PET_AGE_CATEGORIES`, `PET_SEXES`, `PET_SIZES`, `PET_HEALTH_STATUSES`, `PET_COMPATIBILITIES`, `PET_TEMPERAMENTS`, `PERSON_STATUSES`, `PERSON_CREATE_STATUSES`, and `SURRENDER_URGENCIES`. Their types are derived from them.
- `preparePetCreate(input)` returns the exact body `pets.create` sends, without a request.
- Every request sends `X-Api-Version`, exported as `API_VERSION`.
- The SDK no longer counts an application's pets itself. The API enforces the form's `max_pets`, up to five.
- A pet missing required fields names all of them in one error, such as `Pet is missing required fields: species, sex`.

### Fixed

- A refresh that fails with a network error, timeout, 408, 429, or 5xx keeps the cached response until its stale window ends, including when a `forceRefresh` read fails. In 2.2.0 it dropped the response, so the next read failed too. Other API errors, such as 401, 403, and 404, still drop it.
- Setting `timeout` no longer shrinks the whole request budget to one attempt. `totalTimeout` defaults to 30 seconds, or `timeout` when that is longer.

### Removed

| Removed | Use instead |
| ------- | ----------- |
| `pets.getFields()`, `pets.getCustomFields()` | `(await pets.getForm()).fields` |
| `people.getFields(type)`, `people.getCustomFields(type)` | `(await people.getForm(type)).fields` |
| `pets.getForm({ petIdentifier })` | `pets.getForm(idOrCustomId)` |
| `CustomField` | `FormField` |
| `PetCustomFieldsResponse`, `PersonCustomFieldsResponse` | `PetForm`, `PersonForm` |
| `CONTRACT_TYPES`, `ContractType` | `PERSON_TYPES`, `PersonType` |
| `WriteOptions.retry` | `{ idempotencyKey: false }` for one write, or `retryLimit: 0` on the client |
| `getForm(..., { forceRefresh: true })` | `invalidateCache("pets:form")` or `invalidateCache("people:form:<type>")` before the call |

The form cache keys are now `pets:form` and `people:form:<type>`.

## [2.2.0] - 2026-12-07

- Use `pets.getFields()` and `people.getFields(type)` to list form fields. Use `getForm()` for workspace settings such as pet statuses and application rules.
- Call `pets.getForm({ petIdentifier })` to load an existing pet’s assigned form and the timestamp for a safe update.
- New pets start private. Set `show_public: true` to make them public. Pet creation uses API 2.1.0 for active status validation.
- Read internal pet answers with `pets.get(id, { includeInternal: true })` and a key with **Read internal pet fields**.
- Create a surrender and its intake pets in one request on API 2.1.0.
- Pet responses from API 2.1.0 return display-ready weights such as `45lbs`, including for imported pets.

### Deprecated

- `pets.getCustomFields()` and `people.getCustomFields(type)`. Use `getFields()`.
- `CustomField`. Use `FormField`.

## [2.1.0] - 2026-11-30

- Added `pets.update(id, input, { expectedUpdatedAt })` to protect newer edits. Pass the pet's last-read `updated_at`. If the record changed, the SDK throws `PawPlacerStaleUpdateError` with `currentUpdatedAt` and clears cached pet reads.
- Exported `PetUpdateOptions` and `PawPlacerStaleUpdateError`.

## [2.0.0] - 2026-11-25

### Upgrade from 1.x

- Requires Node.js 22.12 or later.
- Catch `PawPlacerApiError` for non-2xx responses. Errors without an API error body use `http_<status>` as their code.
- Removed `cache.refreshFrequency` and `cache.refreshFrequencyMinutes`. Use `cache.ttlSeconds`.
- Removed `invalidateCache()` with no argument. Use `clearCache()`.
- Removed `client.getPetById(id)`, `pets.getById`, and `people.getById`. Use `pets.get` and `people.get`.
- Removed `client.findPets(filter, limit)`. Use `pets.list({ ...filter, limit })`.
- Removed `pets.findMany` and `people.findMany`. Use `(await list(params)).data` for one page or `listAll(params)` for every page.
- Removed `pets.search(query)` and `pets.getByStatus(status)`. Use `pets.list({ search: query })` and `pets.list({ status })`.
- Removed `breeds`, `colors`, and `is_published` from `PetCreateInput`. Use `breed`, `color`, and `show_public`.
- Replaced `CreateOptions`, `CreatePetOptions`, and `CreatePersonOptions` with `WriteOptions`. Replaced `PetCustomField` and `PersonCustomField` with `CustomField`.
- Removed the exports `RequestManager`, `CacheManager`, `KyRequestOptions`, `RequestOptions`, `RequestCacheOptions`, `CacheSettings`, `CachePolicy`, `CacheMetrics`, the `validate*` helpers, `normalizeApiError`, `throwApiError`, and `throwIfApiError`.
- `PetsApi`, `PeopleApi`, `AdoptionFeesApi`, and `ContractsApi` are type-only exports. The corresponding client properties are read-only.
- `Pet.status` is a string containing the workspace status label. Unset pet enum fields can be `""`. Surrender `urgency` accepts `low`, `normal`, `high`, or `urgent`.

### Added

- Use `pets.listAll(params)` and `people.listAll(params)` to iterate over every page.
- Clear supported pet fields with `""` for text and `[]` for lists. `pets.create` can omit `health`.
- Added the full species list, `houseTrained` compatibility, and the `hold_until` pet field.
- Read and submit volunteer `skills`, `interests`, `preferred_roles`, and `languages`.
- Pass `template_id` and `external_user_id` when submitting an application. A changed form returns `409 form_changed`.
- Exported `PetUpdateInput`, `WriteOptions`, `PERSON_TYPES`, `CONTRACT_TYPES`, and `SDK_VERSION`.
- Added `lastResponseMeta.sampleData` and `Pet.is_sample`. Requests identify the SDK version in `User-Agent`.

### Changed

- Cached reads follow `Cache-Control`, including after a `304`. The default API policy is 60 seconds fresh and five minutes of stale-while-revalidate. Failed background refreshes retain the last successful response.
- `pets.update` skips retries with `{ retry: false }` or `{ idempotencyKey: false }`.
- Disabling the cache also disables storage of ETag response bodies. Eviction uses least-recently-used order.
- `lastResponseMeta.rateLimit` is omitted when rate-limit usage is unknown.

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
