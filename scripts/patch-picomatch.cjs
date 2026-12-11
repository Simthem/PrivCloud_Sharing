#!/usr/bin/env node

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const PATCH_MARKER = "CVE-2026-112366: reject single-branch extglobs";
const SUPPORTED_VERSIONS = new Set(["4.0.4", "4.0.5", "4.0.6", "4.0.7"]);

const HELPER = `
// ${PATCH_MARKER} whose body contains an unbounded wildcard. Repeating an
// expression that can already consume an arbitrary number of characters lets
// the generated RegExp backtrack exponentially on a short non-matching input.
const hasUnescapedStar = pattern => {
  let bracket = 0;
  let escaped = false;

  for (const ch of pattern) {
    if (escaped === true) {
      escaped = false;
      continue;
    }

    if (ch === '\\\\') {
      escaped = true;
      continue;
    }

    if (ch === '[') {
      bracket++;
      continue;
    }

    if (ch === ']' && bracket > 0) {
      bracket--;
      continue;
    }

    if (bracket === 0 && ch === '*') {
      return true;
    }
  }

  return false;
};

`;

const HELPER_ANCHOR = "const isPlainBranch = branch => {";
const BRANCH_ANCHOR =
  "  const branches = splitTopLevel(body).map(branch => branch.trim());\n";
const BRANCH_GUARD = `
  if (branches.length === 1 && hasUnescapedStar(branches[0])) {
    return { risky: true };
  }
`;

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`)
  );
}

function assertContainedFile(root, filename) {
  const stats = fs.lstatSync(filename);
  assert.ok(stats.isFile() && !stats.isSymbolicLink(), `Unsafe file: ${filename}`);
  const realFile = fs.realpathSync(filename);
  assert.ok(isInside(root, realFile), `File escaped node_modules: ${filename}`);
  assert.equal(realFile, filename, `Unexpected file indirection: ${filename}`);
  return realFile;
}

function findInstalledPicomatchPackages() {
  const requestedRoot = path.join(process.cwd(), "node_modules");
  if (!fs.existsSync(requestedRoot)) return { packages: [], root: null };

  const rootStats = fs.lstatSync(requestedRoot);
  assert.ok(
    rootStats.isDirectory() && !rootStats.isSymbolicLink(),
    "node_modules must be a real directory",
  );
  const root = fs.realpathSync(requestedRoot);
  const matches = [];
  const pending = [root];

  while (pending.length > 0) {
    const directory = pending.pop();
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (
        !entry.isDirectory() ||
        entry.isSymbolicLink() ||
        entry.name === ".bin"
      )
        continue;

      const child = path.join(directory, entry.name);
      const realChild = fs.realpathSync(child);
      assert.ok(isInside(root, realChild), `Package escaped node_modules: ${child}`);

      if (
        entry.name === "picomatch" &&
        fs.existsSync(path.join(realChild, "package.json")) &&
        fs.existsSync(path.join(realChild, "lib", "parse.js"))
      ) {
        assertContainedFile(root, path.join(realChild, "package.json"));
        assertContainedFile(root, path.join(realChild, "lib", "parse.js"));
        matches.push(realChild);
        continue;
      }
      pending.push(realChild);
    }
  }
  return { packages: matches, root };
}

function assertPatchedSource(source, label = "picomatch") {
  assert.match(source, new RegExp(PATCH_MARKER), label);
  assert.match(
    source,
    /branches\.length === 1 && hasUnescapedStar\(branches\[0\]\)/,
    label,
  );
}

function assertPatchedPicomatch(picomatch) {
  assert.equal(typeof picomatch, "function");
  for (const pattern of ["+(*)", "+(*a)", "*(*)", "*(*a)"]) {
    const expression = picomatch.makeRe(pattern).source;
    assert.match(
      expression,
      /\\[+*]\\\(/,
      `${pattern} must be treated as a literal instead of a repeated wildcard`,
    );
  }
  assert.equal(picomatch("+(a)")("aaa"), true);
  assert.equal(picomatch("+(\\*)")("***"), true);
  assert.equal(picomatch("+([*])")("***"), true);

  const startedAt = process.hrtime.bigint();
  assert.equal(picomatch("+(*a)")("a".repeat(96) + "!"), false);
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  assert.ok(elapsedMs < 100, `patched matcher took ${elapsedMs.toFixed(1)} ms`);
}

function patchPackage(root, packageRoot) {
  const manifestPath = assertContainedFile(
    root,
    path.join(packageRoot, "package.json"),
  );
  const parserPath = assertContainedFile(
    root,
    path.join(packageRoot, "lib", "parse.js"),
  );
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.name, "picomatch", manifestPath);

  let source = fs.readFileSync(parserPath, "utf8");
  if (!source.includes(PATCH_MARKER)) {
    assert.ok(
      SUPPORTED_VERSIONS.has(manifest.version),
      `Unsupported picomatch version ${manifest.version} at ${packageRoot}`,
    );
    assert.equal(
      source.split(HELPER_ANCHOR).length,
      2,
      `Unexpected helper anchor in ${parserPath}`,
    );
    assert.equal(
      source.split(BRANCH_ANCHOR).length,
      2,
      `Unexpected branch anchor in ${parserPath}`,
    );
    source = source.replace(HELPER_ANCHOR, HELPER + HELPER_ANCHOR);
    source = source.replace(BRANCH_ANCHOR, BRANCH_ANCHOR + BRANCH_GUARD);
    fs.writeFileSync(parserPath, source);
  }

  assertPatchedSource(fs.readFileSync(parserPath, "utf8"), parserPath);
  return manifest.version;
}

function patchInstalledPicomatch() {
  const discovered = findInstalledPicomatchPackages();
  if (discovered.root === null) return 0;
  const packages = [...new Set(discovered.packages)].sort();
  for (const packageRoot of packages) {
    patchPackage(discovered.root, packageRoot);
    process.stdout.write(`patched picomatch at ${packageRoot}\n`);
  }
  return packages.length;
}

if (require.main === module) {
  assert.equal(
    process.argv.length,
    2,
    "patch-picomatch.cjs does not accept paths or command-line options",
  );
  patchInstalledPicomatch();
}

module.exports = {
  PATCH_MARKER,
  assertPatchedPicomatch,
  assertPatchedSource,
  patchInstalledPicomatch,
};
