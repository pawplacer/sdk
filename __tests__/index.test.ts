import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import * as sdk from "../src";

describe("package entrypoint", () => {
  it("exports only the client, error classes, and constants at runtime", () => {
    expect(Object.keys(sdk).sort()).toEqual([
      "API_VERSION",
      "DEFAULT_API_URL",
      "PERSON_CREATE_STATUSES",
      "PERSON_STATUSES",
      "PERSON_TYPES",
      "PET_AGE_CATEGORIES",
      "PET_COMPATIBILITIES",
      "PET_HEALTH_STATUSES",
      "PET_SEXES",
      "PET_SIZES",
      "PET_SPECIES",
      "PET_TEMPERAMENTS",
      "PawPlacerApiError",
      "PawPlacerClient",
      "PawPlacerResponseValidationError",
      "PawPlacerStaleUpdateError",
      "SDK_VERSION",
      "SURRENDER_URGENCIES",
      "preparePetCreate",
    ]);
  });

  it("SDK_VERSION matches package.json", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    expect(sdk.SDK_VERSION).toBe(pkg.version);
  });
});
