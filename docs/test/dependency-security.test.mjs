import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import qs from "qs";

const docsRoot = fileURLToPath(new URL("../", import.meta.url));

test("locked query parsers, worker pools, HTML and selector parsers include the security fixes", () => {
  const lock = JSON.parse(
    readFileSync(path.join(docsRoot, "package-lock.json")),
  );
  for (const [name, expected] of [
    ["qs", "6.17.0"],
    ["tinypool", "2.1.2"],
    ["postcss-selector-parser", "7.1.8"],
    ["css-what", "8.1.0"],
    ["parse5", "8.1.1"],
    ["serialize-javascript", "7.1.7"],
    ["webpack-dev-server", "6.4.1"],
    ["webpack-dev-middleware", "8.9.1"],
    ["image-size", "2.4.0"],
    ["open", "11.0.4"],
  ]) {
    const entries = Object.entries(lock.packages).filter(
      ([location]) =>
        location.endsWith(`/node_modules/${name}`) ||
        location === `node_modules/${name}`,
    );
    assert.ok(entries.length > 0, `${name} must be installed`);
    for (const [location, entry] of entries)
      assert.equal(entry.version, expected, location);
  }
});

test("Tinypool ignores inherited worker and task options", () => {
  const directory = mkdtempSync(
    path.join(tmpdir(), "privcloud-worker-security-"),
  );
  try {
    const legitimate = path.join(directory, "legitimate.mjs");
    const substituted = path.join(directory, "substituted.mjs");
    writeFileSync(
      legitimate,
      "export default (value) => ({ value: value * 2, injected: process.env.PRIVCLOUD_POLLUTION_FIXTURE ?? null });",
    );
    writeFileSync(
      substituted,
      'export default () => ({ value: "substituted" });',
    );
    const probe = path.join(directory, "probe.mjs");
    writeFileSync(
      probe,
      `
      import assert from "node:assert/strict";
      import Tinypool from ${JSON.stringify(new URL("../node_modules/tinypool/dist/index.js", import.meta.url).href)};
      Object.prototype.execArgv = ["--require", ${JSON.stringify(path.join(directory, "missing.cjs"))}];
      Object.prototype.env = { PRIVCLOUD_POLLUTION_FIXTURE: "inherited" };
      Object.prototype.filename = ${JSON.stringify(substituted)};
      let pool;
      try {
        pool = new Tinypool({ filename: ${JSON.stringify(legitimate)}, minThreads: 1, maxThreads: 1 });
        assert.deepEqual(await pool.run(21, {}), { value: 42, injected: null });
      } finally {
        delete Object.prototype.execArgv;
        delete Object.prototype.env;
        delete Object.prototype.filename;
        await pool?.destroy();
      }
    `,
    );
    const result = spawnSync(process.execPath, [probe], {
      cwd: docsRoot,
      encoding: "utf8",
      timeout: 5_000,
    });
    assert.equal(result.error, undefined, result.error?.message);
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("SVGO parses and writes back deeply nested selectors without exhausting the stack", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=commonjs",
      "--eval",
      `
    const assert = require("node:assert/strict");
    const cssWhat = require("css-what");
    const { optimize } = require("svgo");
    const nested = "a" + ":not(".repeat(20_000) + "b" + ")".repeat(20_000);
    assert.equal(cssWhat.stringify(cssWhat.parse(nested)), nested);
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><style>g > rect:not(.x) { fill: red }</style>' +
      '<g><rect width="1" height="1"/><rect class="x" width="2" height="2"/></g></svg>';
    const out = optimize(svg, { plugins: ["inlineStyles"] }).data;
    assert.match(out, /<rect width="1" height="1" style="fill:red"\\/>/);
  `,
    ],
    { cwd: docsRoot, encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, result.stderr);
});

test("flat CSS selectors are parsed within a bounded execution time", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=commonjs",
      "--eval",
      `
    const assert = require("node:assert/strict");
    const parser = require("postcss-selector-parser");
    const selector = ".a".repeat(40_000);
    assert.equal(parser().astSync(selector).first.nodes.length, 40_000);
    const normal = 'article > a[href="/download"]:not(.disabled), #team';
    assert.equal(parser().processSync(normal), normal);
  `,
    ],
    { cwd: docsRoot, encoding: "utf8", timeout: 4_000 },
  );
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, result.stderr);
});

test("qs comma arrays safely serialize untrusted toString properties", () => {
  // GHSA-6pq8-jhm2-2vcw / SNYK-JS-QS-20943482. Each vector threw on 6.16.0.
  const inputs = [
    qs.parse("a[0][toString]=x", { allowPrototypes: true }),
    JSON.parse('{"a":[{"toString":"x"}]}'),
    qs.parse("a[][b]=c", { plainObjects: true }),
  ];
  for (const input of inputs)
    for (const encodeValuesOnly of [false, true])
      assert.equal(
        decodeURIComponent(
          qs.stringify(input, { arrayFormat: "comma", encodeValuesOnly }),
        ),
        "a=[object Object]",
      );
  assert.equal(
    decodeURIComponent(
      qs.stringify({ a: ["one", "two"] }, { arrayFormat: "comma" }),
    ),
    "a=one,two",
  );
});

test("HTML tooling only reaches domutils 4.1.2", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(docsRoot, "package.json")),
  );
  assert.equal(manifest.overrides.domutils, "4.1.2");
  assert.equal(manifest.overrides["css-select"], "7.0.0");
  const listed = spawnSync("npm", ["ls", "domutils", "--all", "--json"], {
    cwd: docsRoot,
    encoding: "utf8",
  });
  const found = [];
  const walk = (dependencies = {}, trail = []) => {
    for (const [name, node] of Object.entries(dependencies)) {
      if (name === "domutils") found.push([trail.join(" > "), node.version]);
      walk(node.dependencies, [...trail, name]);
    }
  };
  walk(JSON.parse(listed.stdout).dependencies);
  assert.ok(found.length > 0);
  for (const [trail, version] of found) assert.equal(version, "4.1.2", trail);
});

test("the disabled blog feed resolves cheerio to an inert local package", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(docsRoot, "package.json")),
  );
  const lock = JSON.parse(
    readFileSync(path.join(docsRoot, "package-lock.json")),
  );
  assert.equal(manifest.overrides.cheerio, "$cheerio");
  assert.equal(lock.packages["node_modules/cheerio"].link, true);
  assert.equal(
    lock.packages["node_modules/cheerio"].resolved,
    "vendor/disabled-cheerio",
  );
  for (const location of Object.keys(lock.packages))
    assert.ok(
      !/(?:^|\/)node_modules\/(?:cheerio-select|parse5-htmlparser2-tree-adapter|parse5-parser-stream|encoding-sniffer)$/.test(
        location,
      ),
      location,
    );
  const blogRequire = createRequire(
    path.join(
      docsRoot,
      "node_modules/@docusaurus/plugin-content-blog/lib/feed.js",
    ),
  );
  assert.equal(
    blogRequire.resolve("cheerio"),
    path.join(docsRoot, "vendor", "disabled-cheerio", "index.cjs"),
  );
  assert.throws(() => blogRequire("cheerio").load("<p>feed</p>"), {
    message: "The documentation blog feed is disabled.",
  });
  const config = readFileSync(
    path.join(docsRoot, "docusaurus.config.ts"),
    "utf8",
  );
  assert.match(config, /blog: false/);
});

test("the documentation build resolves html-minifier-terser to a local pass-through", () => {
  const manifest = JSON.parse(
    readFileSync(path.join(docsRoot, "package.json"), "utf8"),
  );
  const lock = JSON.parse(
    readFileSync(path.join(docsRoot, "package-lock.json"), "utf8"),
  );
  assert.equal(
    manifest.overrides["html-minifier-terser"],
    "$html-minifier-terser",
  );
  const copies = Object.entries(lock.packages).filter(([name]) =>
    /(?:^|\/)node_modules\/html-minifier-terser$/.test(name),
  );
  assert.ok(copies.length > 0);
  for (const [name, entry] of copies) {
    assert.equal(entry.link, true, name);
    assert.equal(entry.resolved, "vendor/disabled-html-minifier", name);
  }
  for (const consumer of ["@docusaurus/bundler", "html-webpack-plugin"]) {
    const consumerRequire = createRequire(
      path.join(docsRoot, "node_modules", consumer, "package.json"),
    );
    const page = "<!-- kept --><p>page</p>";
    assert.equal(consumerRequire("html-minifier-terser").minify(page), page);
  }
});

test("the webpack loaders parse schema addresses with fast-uri", () => {
  for (const loader of ["file-loader", "null-loader", "url-loader"]) {
    const loaderRequire = createRequire(
      path.join(docsRoot, "node_modules", loader, "package.json"),
    );
    const ajvRequire = createRequire(loaderRequire.resolve("ajv"));
    assert.equal(ajvRequire("uri-js/package.json").name, "fast-uri", loader);
    const Ajv = loaderRequire("ajv");
    const validate = new Ajv().compile({
      $id: "https://example.test/root.json",
      definitions: { name: { $id: "name.json", type: "string" } },
      $ref: "name.json",
    });
    assert.equal(validate("page"), true, loader);
    assert.equal(validate(1), false, loader);
  }
});

test("the browser opener stays callable from the CommonJS tools", () => {
  for (const consumer of ["@docusaurus/core", "patch-package"]) {
    const consumerRequire = createRequire(
      path.join(docsRoot, "node_modules", consumer, "package.json"),
    );
    const opener = consumerRequire("open");
    assert.equal(opener.__esModule, true, consumer);
    assert.equal(typeof opener.default, "function", consumer);
  }
});
