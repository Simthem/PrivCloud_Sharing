import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const picomatch = require("picomatch");
const { assertPatchedPicomatch } = require("../../scripts/patch-picomatch.cjs");

function readJson(relativePath) {
  return JSON.parse(
    readFileSync(new URL(`../../${relativePath}`, import.meta.url), "utf8"),
  );
}

test("all JavaScript projects pin the reviewed picomatch base release", () => {
  for (const directory of ["backend", "docs", "frontend", "scripts"]) {
    const manifest = readJson(`${directory}/package.json`);
    const lock = readJson(`${directory}/package-lock.json`);
    assert.equal(manifest.overrides.picomatch, "4.0.7", directory);
    const installed = lock.packages["node_modules/picomatch"];
    if (installed) assert.equal(installed.version, "4.0.7", directory);
  }
});

test("the installed frontend copy rejects single-branch repeated wildcards", () => {
  assertPatchedPicomatch(picomatch);
});

test("the patcher accepts no external path and never dynamically requires a package", () => {
  const source = readFileSync(
    new URL("../../scripts/patch-picomatch.cjs", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /process\.argv\.slice/);
  assert.doesNotMatch(source, /require\((?:packageRoot|[^"'])/);
  assert.match(source, /process\.argv\.length/);
});

test("both Docker builds use fixed working directories and omit a standalone npm package", () => {
  for (const filename of ["Dockerfile", "Dockerfile.full-build"]) {
    const source = readFileSync(
      new URL(`../../${filename}`, import.meta.url),
      "utf8",
    );
    assert.match(source, /CVE-2026-112366/);
    assert.match(source, /patch-picomatch\.cjs/);
    assert.match(source, /next-compiled-picomatch/);
    assert.match(source, /rm -rf "\$REAL"/);
    assert.doesNotMatch(source, /patch-picomatch\.cjs --verify/);
    assert.doesNotMatch(source, /picomatch-4\.0\.4\.tgz/);
    assert.doesNotMatch(source, /"version":"4\.0\.4"/);
  }
});
