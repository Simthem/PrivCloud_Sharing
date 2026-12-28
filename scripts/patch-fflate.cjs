#!/usr/bin/env node
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const MARKER = "Bound ZIP extraction before allocation";
const ORIGINAL_HASHES = {
  "esm/browser.js":
    "5b481cfde32ce03ade6f88e8be3561ffacb56962ae4451da4506b0ed3a6c378c",
  "esm/index.mjs":
    "bbf9aea1da4313c2cdba6d808881f180adb8a9e41b9e21c03572496275106ff5",
  "lib/browser.cjs":
    "0a2a1c90621ef455ab455a0eaa141fddb002a6770bc7978d362fb8c2d187ba86",
  "lib/node.cjs":
    "079cdfff1df5f069af1899dc761f5fd0b1bce06808c9bb0bad1f465943ce066f",
  "lib/index.cjs":
    "a833f1b889ae5edd26f296d33b40a440def41f25c2d1ea94fc0144c4d6df2216",
  "umd/index.js":
    "f1207c7b7730d0138d47f46498c8fcfbf55dcfd0a9c76aeafa3c9c1d8b0abc60",
};

// This function is embedded in each distributed entry point. It must be standalone.
function zipAllocationPreflight(data, maxWorkers) {
  const fail = () => {
    throw new RangeError(
      "ZIP extraction exceeds limits or has unsupported metadata",
    );
  };
  const maxEntry = 32 * 1024 * 1024;
  const maxTotal = 64 * 1024 * 1024;
  if (!data || data.length < 22 || data.length > maxTotal) fail();
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (offset) => view.getUint16(offset, true);
  const u32 = (offset) => view.getUint32(offset, true);
  let end = data.length - 22;
  const lower = Math.max(0, data.length - 65557);
  // Match the upstream reader's first EOCD candidate, including inside comments.
  while (end >= lower && u32(end) !== 0x06054b50) end--;
  if (end < lower || end + 22 + u16(end + 20) !== data.length) fail();
  const count = u16(end + 10);
  const start = u32(end + 16);
  const directoryEnd = start + u32(end + 12);
  if (
    u16(end + 4) ||
    u16(end + 6) ||
    count !== u16(end + 8) ||
    count > 1024 ||
    directoryEnd !== end ||
    directoryEnd - start > 2 * 1024 * 1024 ||
    (end >= 20 && u32(end - 20) === 0x07064b50)
  )
    fail();
  let cursor = start;
  let total = 0;
  let workers = 0;
  const names = new Set();
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > directoryEnd || u32(cursor) !== 0x02014b50) fail();
    const flags = u16(cursor + 8);
    const method = u16(cursor + 10);
    const compressed = u32(cursor + 20);
    const expanded = u32(cursor + 24);
    const nameLength = u16(cursor + 28);
    const next = cursor + 46 + nameLength + u16(cursor + 30) + u16(cursor + 32);
    const local = u32(cursor + 42);
    if (
      flags & 0x41 ||
      ![0, 8].includes(method) ||
      nameLength > 1024 ||
      next > directoryEnd ||
      u16(cursor + 34) ||
      compressed > maxTotal ||
      expanded > maxEntry ||
      (method === 0 && compressed !== expanded) ||
      local + 30 > start
    )
      fail();
    if (
      maxWorkers !== undefined &&
      method === 8 &&
      expanded >= 524288 &&
      compressed <= 0.8 * expanded &&
      ++workers > maxWorkers
    )
      fail();
    total += expanded;
    if (total > maxTotal) fail();
    let name = "";
    for (let n = 0; n < nameLength; n++)
      name += String.fromCharCode(data[cursor + 46 + n]);
    if (
      names.has(name) ||
      ["__proto__", "constructor", "prototype"].includes(name)
    )
      fail();
    names.add(name);
    if (
      u32(local) !== 0x04034b50 ||
      u16(local + 8) !== method ||
      u16(local + 6) !== flags ||
      u16(local + 26) !== nameLength
    )
      fail();
    const body = local + 30 + nameLength + u16(local + 28);
    if (body + compressed > start) fail();
    for (let n = 0; n < nameLength; n++) {
      if (data[local + 30 + n] !== data[cursor + 46 + n]) fail();
    }
    if (
      !(flags & 8) &&
      (u32(local + 18) !== compressed || u32(local + 22) !== expanded)
    )
      fail();
    cursor = next;
  }
  if (cursor !== directoryEnd) fail();
}

function unzip(data, opts, callback) {
  if (!callback) {
    callback = opts;
    opts = {};
  }
  if (typeof callback !== "function")
    return unzipUnchecked(data, opts, callback);
  try {
    zipAllocationPreflight(data, 4);
  } catch (error) {
    const defer =
      typeof queueMicrotask === "function"
        ? queueMicrotask
        : (fn) => setTimeout(fn, 0);
    defer(() => callback(error, null));
    return function () {};
  }
  return unzipUnchecked(data, opts, callback);
}
function unzipSync(data, opts) {
  zipAllocationPreflight(data);
  return unzipSyncUnchecked(data, opts);
}

function helper(format) {
  const exported = format === "esm" ? "export " : "";
  return `\n// ${MARKER}\n${zipAllocationPreflight.toString()}\n${exported}${unzip.toString()}\n${exported}${unzipSync.toString()}\n`;
}
const hash = (source) => createHash("sha256").update(source).digest("hex");

function transform(source, filename) {
  assert.equal(
    hash(source),
    ORIGINAL_HASHES[filename],
    `Unexpected upstream fflate source: ${filename}`,
  );
  if (filename === "umd/index.js") {
    assert.equal(source.split("return _e}").length, 2);
    return source
      .replace("return _e}", `${helper("umd")}return _e}`)
      .replace(
        "_e.unzip=Sn,_e.unzipSync=An;",
        "_e.unzip=unzip,_e.unzipSync=unzipSync;",
      )
      .replace("function Sn(", "function unzipUnchecked(")
      .replace("function An(", "function unzipSyncUnchecked(");
  }
  const prefix = filename.startsWith("esm/") ? "export " : "";
  const asyncAnchor = `${prefix}function unzip(data, opts, cb) {`;
  const syncAnchor = `${prefix}function unzipSync(data, opts) {`;
  assert.equal(source.split(asyncAnchor).length, 2);
  assert.equal(source.split(syncAnchor).length, 2);
  const unchecked = "function unzipUnchecked(data, opts, cb) {";
  return source
    .replace(asyncAnchor, unchecked)
    .replace(syncAnchor, "function unzipSyncUnchecked(data, opts) {")
    .replace(unchecked, helper(prefix ? "esm" : "cjs") + unchecked);
}

function assertPatchedSource(source, filename) {
  const format = filename.startsWith("esm/")
    ? "esm"
    : filename === "umd/index.js"
      ? "umd"
      : "cjs";
  const patch = helper(format);
  assert.equal(
    source.split(patch).length,
    2,
    `Missing or altered fflate guard: ${filename}`,
  );
  let original = source.replace(patch, "");
  if (format === "umd") {
    original = original
      .replace(
        "_e.unzip=unzip,_e.unzipSync=unzipSync;",
        "_e.unzip=Sn,_e.unzipSync=An;",
      )
      .replace("function unzipUnchecked(", "function Sn(")
      .replace("function unzipSyncUnchecked(", "function An(");
  } else {
    const prefix = format === "esm" ? "export " : "";
    original = original
      .replace(
        "function unzipUnchecked(data, opts, cb) {",
        `${prefix}function unzip(data, opts, cb) {`,
      )
      .replace(
        "function unzipSyncUnchecked(data, opts) {",
        `${prefix}function unzipSync(data, opts) {`,
      );
  }
  assert.equal(
    source,
    transform(original, filename),
    `Altered fflate patch: ${filename}`,
  );
}

function regularFile(root, filename) {
  const stats = fs.lstatSync(filename);
  assert.ok(
    stats.isFile() && !stats.isSymbolicLink(),
    `Unsafe fflate file: ${filename}`,
  );
  assert.equal(
    fs.realpathSync(filename),
    filename,
    `Indirect fflate path: ${filename}`,
  );
  const relative = path.relative(root, filename);
  assert.ok(
    relative && !relative.startsWith("..") && !path.isAbsolute(relative),
  );
}

function patchInstalledFflate() {
  const requested = path.resolve("node_modules");
  assert.ok(
    fs.lstatSync(requested).isDirectory() &&
      !fs.lstatSync(requested).isSymbolicLink(),
  );
  const root = fs.realpathSync(requested);
  const pending = [root];
  const packages = [];
  while (pending.length) {
    const directory = pending.pop();
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) {
        assert.notEqual(
          entry.name,
          "fflate",
          "fflate must not be an indirect package",
        );
        continue;
      }
      if (!entry.isDirectory() || entry.name === ".bin") continue;
      const child = path.join(directory, entry.name);
      if (entry.name === "fflate") packages.push(child);
      else pending.push(child);
    }
  }
  assert.ok(packages.length, "fflate dependency is missing");
  const updates = [];
  for (const packageRoot of packages) {
    const manifestPath = path.join(packageRoot, "package.json");
    regularFile(root, manifestPath);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    assert.equal(manifest.name, "fflate");
    assert.equal(
      manifest.version,
      "0.8.4",
      "Review the fflate patch for this version",
    );
    for (const filename of Object.keys(ORIGINAL_HASHES)) {
      const target = path.join(packageRoot, filename);
      regularFile(root, target);
      const source = fs.readFileSync(target, "utf8");
      if (source.includes(MARKER)) assertPatchedSource(source, filename);
      else updates.push([target, transform(source, filename)]);
    }
  }
  // Validate every entry point before changing the installation.
  for (const [filename, source] of updates) fs.writeFileSync(filename, source);
  return packages.length;
}

if (require.main === module) {
  assert.equal(
    process.argv.length,
    2,
    "patch-fflate.cjs accepts no paths or options",
  );
  process.stdout.write(
    `Bounded ZIP extraction verified in ${patchInstalledFflate()} fflate package(s)\n`,
  );
}
module.exports = {
  zipAllocationPreflight,
  transform,
  assertPatchedSource,
  patchInstalledFflate,
  ORIGINAL_HASHES,
};
