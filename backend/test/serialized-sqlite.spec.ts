import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";
import { SerializedSqlite } from "src/prisma/serialized-sqlite";

async function main() {
  const directory = await mkdtemp(path.join(tmpdir(), "serialized-sqlite-"));
  const prisma = new PrismaClient({
    adapter: new SerializedSqlite({ url: `file:${directory}/writes.db` }),
  });
  const row = (previousTokenHash: string) => ({
    previousTokenHash,
    expiresAt: new Date(0),
  });
  const saved = async (previousTokenHash: string) =>
    !!(await prisma.refreshTokenReplay.findUnique({
      where: { previousTokenHash },
    }));
  try {
    await prisma.$executeRawUnsafe(
      `CREATE TABLE "RefreshTokenReplay" (
        "previousTokenHash" TEXT PRIMARY KEY,
        "encryptedResult" TEXT,
        "expiresAt" DATETIME NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    );
    for (const id of ["update", "updateMany", "delete", "raw"])
      await prisma.refreshTokenReplay.create({ data: row(id) });
    const encryptedResult = "changed";
    const changed = async (previousTokenHash: string) =>
      (
        await prisma.refreshTokenReplay.findUniqueOrThrow({
          where: { previousTokenHash },
        })
      ).encryptedResult === encryptedResult;

    const writes: [string, () => Promise<unknown>, () => Promise<boolean>][] = [
      [
        "create",
        () => prisma.refreshTokenReplay.create({ data: row("create") }),
        () => saved("create"),
      ],
      [
        "createMany",
        () => prisma.refreshTokenReplay.createMany({ data: [row("many")] }),
        () => saved("many"),
      ],
      [
        "update",
        () =>
          prisma.refreshTokenReplay.update({
            where: { previousTokenHash: "update" },
            data: { encryptedResult },
          }),
        () => changed("update"),
      ],
      [
        "updateMany",
        () =>
          prisma.refreshTokenReplay.updateMany({
            where: { previousTokenHash: "updateMany" },
            data: { encryptedResult },
          }),
        () => changed("updateMany"),
      ],
      [
        "delete",
        () =>
          prisma.refreshTokenReplay.delete({
            where: { previousTokenHash: "delete" },
          }),
        async () => !(await saved("delete")),
      ],
      [
        "raw SQL",
        () =>
          prisma.$executeRaw`UPDATE "RefreshTokenReplay" SET "encryptedResult" = ${encryptedResult} WHERE "previousTokenHash" = 'raw'`,
        () => changed("raw"),
      ],
    ];

    for (const [name, write, kept] of writes) {
      let release!: () => void;
      let opened!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const ready = new Promise<void>((resolve) => (opened = resolve));
      const transaction = prisma.$transaction(async (tx) => {
        await tx.refreshTokenReplay.create({ data: row("rolled back") });
        opened();
        await gate;
        throw new Error("rollback");
      });
      await ready;
      let done = false;
      const pending = write().then(() => (done = true));
      await delay(20);
      assert.equal(done, false, `${name} waits for the open transaction`);
      await prisma.refreshTokenReplay.count();
      release();
      await assert.rejects(transaction, /rollback/);
      await pending;
      assert.equal(await kept(), true, `${name} survives the rollback`);
      assert.equal(await saved("rolled back"), false);
    }

    await assert.rejects(
      prisma.refreshTokenReplay.create({ data: row("create") }),
      { code: "P2002" },
    );
    await prisma.$executeRawUnsafe(
      'CREATE TABLE "Child" ("id" TEXT REFERENCES "RefreshTokenReplay" DEFERRABLE INITIALLY DEFERRED)',
    );
    await assert.rejects(
      prisma.$transaction(
        (tx) => tx.$executeRaw`INSERT INTO "Child" VALUES ('missing')`,
      ),
    );
    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        index % 2
          ? prisma.refreshTokenReplay.create({ data: row(`burst ${index}`) })
          : prisma.$transaction((tx) =>
              tx.refreshTokenReplay.create({ data: row(`burst ${index}`) }),
            ),
      ),
    );
    assert.equal(
      await prisma.refreshTokenReplay.count({
        where: { previousTokenHash: { startsWith: "burst" } },
      }),
      20,
    );
  } finally {
    await prisma.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
  console.log("Serialized SQLite writes passed");
}

// A lock that is never released would end the process without an error.
process.exitCode = 1;
main().then(
  () => {
    process.exitCode = 0;
  },
  (error) => console.error(error),
);
