import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const loadPackage = createRequire(__filename);
const picomatch = loadPackage("picomatch");
const { assertPatchedPicomatch } = loadPackage(
  "../../scripts/patch-picomatch.cjs",
);

test("the backend picomatch build dependency rejects repeated wildcard extglobs", () => {
  assert.equal(loadPackage("picomatch/package.json").version, "4.0.7");
  assertPatchedPicomatch(picomatch);
});
