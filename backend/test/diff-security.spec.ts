import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

const loadPackage = createRequire(__filename);
const root = path.resolve(__dirname, "..");
const diff = loadPackage("diff");

function readJson(filename: string) {
  return JSON.parse(readFileSync(path.join(root, filename), "utf8"));
}

function patches(count: number) {
  return Array.from({ length: count }, (_, index) =>
    diff.structuredPatch(`f${index}`, `f${index}`, "a\n", "b\n"),
  );
}

test("backend and scripts install the local diff and no upstream copy", () => {
  for (const [project, declaration, target] of [
    [".", "file:./vendor/safe-diff", "vendor/safe-diff"],
    [
      "../scripts",
      "file:../backend/vendor/safe-diff",
      "../backend/vendor/safe-diff",
    ],
  ]) {
    const manifest = readJson(`${project}/package.json`);
    const lock = readJson(`${project}/package-lock.json`);
    const declared =
      manifest.dependencies?.diff ?? manifest.devDependencies?.diff;
    assert.equal(declared, declaration);
    assert.equal(manifest.overrides.diff, "$diff");
    for (const [name, entry] of Object.entries<{
      link?: boolean;
      resolved?: string;
    }>(lock.packages)) {
      if (!name.endsWith("node_modules/diff")) continue;
      assert.equal(entry.link, true, `${project} ${name} is upstream diff`);
      assert.equal(entry.resolved, target);
    }
  }
  const consumer = path.dirname(loadPackage.resolve("ts-node/package.json"));
  const installed = loadPackage.resolve("diff/package.json", {
    paths: [consumer],
  });
  assert.equal(
    JSON.parse(readFileSync(installed, "utf8")).name,
    "@privcloud/safe-diff",
  );
});

test("the runtime images copy the directory node_modules/diff links to", () => {
  for (const name of ["Dockerfile", "Dockerfile.full-build"]) {
    const dockerfile = readFileSync(path.join(root, "..", name), "utf8");
    const modules = dockerfile.indexOf(
      "--from=backend-builder /opt/app/backend/node_modules ./node_modules",
    );
    const vendor = dockerfile.indexOf(
      "COPY --chown=1000:1000 backend/vendor/safe-diff ./vendor/safe-diff",
    );
    assert.ok(modules > 0 && vendor > modules, name);
  }
});

test("applyPatches handles thousands of synchronous sections without recursion", () => {
  let loaded = 0;
  let completed = 0;
  diff.applyPatches(patches(20_000), {
    loadFile: (_index: unknown, callback: (e: unknown, d: string) => void) => {
      loaded++;
      callback(null, "a\n");
    },
    patched: (_i: unknown, _c: unknown, callback: (e?: unknown) => void) =>
      callback(),
    complete: (error?: unknown) => {
      assert.equal(error, undefined);
      completed++;
    },
  });
  assert.equal(loaded, 20_000);
  assert.equal(completed, 1);
});

test("applyPatches keeps one section at a time with asynchronous callbacks", async () => {
  const events: string[] = [];
  await new Promise<void>((resolve, reject) =>
    diff.applyPatches(patches(4), {
      loadFile: (
        index: { oldFileName: string },
        callback: (e: unknown, d: string) => void,
      ) => {
        events.push(`load ${index.oldFileName}`);
        if (index.oldFileName === "f1")
          setImmediate(() => callback(null, "a\n"));
        else callback(null, "a\n");
      },
      patched: (
        index: { oldFileName: string },
        content: string,
        callback: (e?: unknown) => void,
      ) => {
        events.push(`write ${index.oldFileName} ${JSON.stringify(content)}`);
        if (index.oldFileName === "f2") setImmediate(() => callback());
        else callback();
      },
      complete: (error?: unknown) => (error ? reject(error) : resolve()),
    }),
  );
  assert.deepEqual(
    events,
    ["f0", "f1", "f2", "f3"].flatMap((file) => [
      `load ${file}`,
      `write ${file} "b\\n"`,
    ]),
  );
});

test("applyPatches stops at the first callback error", () => {
  const failure = new Error("unreadable");
  const seen: unknown[] = [];
  let loaded = 0;
  diff.applyPatches(patches(3), {
    loadFile: (_index: unknown, callback: (e: unknown, d?: string) => void) => {
      loaded++;
      callback(failure);
    },
    patched: () => assert.fail("no section may be written"),
    complete: (error?: unknown) => seen.push(error),
  });
  assert.equal(loaded, 1);
  assert.deepEqual(seen, [failure]);
});

test("diffLines keeps the jsdiff 8 result ts-node reads", () => {
  assert.deepEqual(
    diff
      .diffLines("const a = 1\nconst b = 2\n", "const a = 1\nconst c = 3\n")
      .map((change: { value: string; added: boolean; removed: boolean }) => [
        change.value,
        change.added,
        change.removed,
      ]),
    [
      ["const a = 1\n", false, false],
      ["const b = 2\n", false, true],
      ["const c = 3\n", true, false],
    ],
  );
});
