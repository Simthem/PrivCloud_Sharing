import assert from "node:assert/strict";
import { test } from "node:test";
import { uniqueZipEntryName } from "../src/utils/uploadPath.util.ts";

test("files with the same name in different shares get distinct zip entries", () => {
  const used = new Set();
  assert.deepEqual(
    [
      "report.pdf",
      "report.pdf",
      "Report.PDF",
      "notes",
      "notes",
      "a.b.txt",
      "a.b.txt",
    ].map((name) => uniqueZipEntryName(name, used)),
    [
      "report.pdf",
      "report (2).pdf",
      "Report (3).PDF",
      "notes",
      "notes (2)",
      "a.b.txt",
      "a.b (2).txt",
    ],
  );
});

test("a renamed entry never takes a name used later in the folder", () => {
  const used = new Set();
  assert.deepEqual(
    ["x.txt", "x.txt", "x (2).txt"].map((name) =>
      uniqueZipEntryName(name, used),
    ),
    ["x.txt", "x (2).txt", "x (2) (2).txt"],
  );
});
