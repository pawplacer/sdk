import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const commonjs = require("pawplacer-sdk");
const esm = await import("pawplacer-sdk");
const { version } = require("pawplacer-sdk/package.json");

for (const sdk of [commonjs, esm]) {
  assert.equal(typeof sdk.PawPlacerClient, "function");
  assert.equal(sdk.SDK_VERSION, version);
  assert.equal(sdk.API_VERSION, "3.0.0");
}
console.log(`Loaded pawplacer-sdk ${version} with require and import.`);
