import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import * as sdk from "../src";

describe("package entrypoint", () => {
  it("exports only the client, error classes, helpers, and constants at runtime, with resource classes as types only", () => {
    expect(Object.keys(sdk).sort()).toEqual([
      "API_VERSION",
      "DEFAULT_API_URL",
      "FORM_FIELD_TYPES",
      "PERSON_STATUSES",
      "PERSON_TYPES",
      "PET_AGE_CATEGORIES",
      "PET_COMPATIBILITIES",
      "PET_HEALTH",
      "PET_LISTING_ANSWERS",
      "PET_LISTING_FIELDS",
      "PET_SEXES",
      "PET_SIZES",
      "PET_SPECIES",
      "PET_TEMPERAMENTS",
      "PLACEMENT_FIELDS",
      "PawPlacerApiError",
      "PawPlacerClient",
      "PawPlacerConnectionError",
      "PawPlacerError",
      "PawPlacerInputError",
      "PawPlacerResponseValidationError",
      "PawPlacerStaleUpdateError",
      "SDK_VERSION",
      "SURRENDER_URGENCIES",
      "label",
      "placementContactErrors",
      "responseMeta",
    ]);
  });

  it("SDK_VERSION matches package.json", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    expect(sdk.SDK_VERSION).toBe(pkg.version);
  });
});
