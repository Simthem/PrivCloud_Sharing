import "reflect-metadata";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { SigningE2EService } from "src/signing/signing-e2e.service";

type Finalizer = {
  finalizeOnce: (
    documentId: string,
    fileName: string,
    content: Buffer,
    hash: string,
  ) => Promise<void>;
};

// The encrypted final document is stored once and a cancelled request stays
// cancelled, on a migrated SQLite database.
async function main() {
  const directory = await mkdtemp(join(tmpdir(), "privcloud-finalization-"));
  const connectionString = `file:${join(directory, "fixture.db")}`;
  await writeFile(join(directory, "fixture.db"), "");
  try {
    execFileSync(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      {
        cwd: process.cwd(),
        env: { ...process.env, DATABASE_URL: connectionString },
        stdio: "pipe",
      },
    );
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
  const prisma = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: connectionString }),
  });

  let stored = 0;
  let duringEvidence = async () => {};
  const service = new SigningE2EService(
    prisma as never,
    {} as never,
    { storeFileByKey: async () => void stored++ } as never,
    {} as never,
    {} as never,
    {} as never,
    { createFinalEvidence: () => duringEvidence() } as never,
  ) as unknown as Finalizer;
  const finalize = (id: string) =>
    service.finalizeOnce(id, "a.pdf", Buffer.from("sealed"), "a".repeat(64));
  const conflict = (error: { getStatus?: () => number }) =>
    error.getStatus?.() === 409;

  try {
    const userId = randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        username: "requester",
        email: `${userId}@example.test`,
      },
    });
    const request = async () =>
      (
        await prisma.signatureDocument.create({
          data: {
            fileName: "a.pdf",
            title: "a.pdf",
            fileKey: "a",
            originalFileKey: "a",
            status: "AWAITING_FINALIZATION",
            isE2EEncrypted: true,
            ownerId: userId,
            creatorId: userId,
          },
        })
      ).id;
    const statusOf = async (id: string) =>
      (await prisma.signatureDocument.findUniqueOrThrow({ where: { id } }))
        .status;

    const raced = await request();
    const results = await Promise.allSettled([
      finalize(raced),
      finalize(raced),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(stored, 1);
    assert.equal(await statusOf(raced), "COMPLETED");
    assert.equal(
      await prisma.signatureAuditEvent.count({ where: { documentId: raced } }),
      1,
    );
    await assert.rejects(finalize(raced), conflict);

    const cancelled = await request();
    duringEvidence = async () => {
      await prisma.signatureDocument.update({
        where: { id: cancelled },
        data: { status: "CANCELLED" },
      });
    };
    await assert.rejects(finalize(cancelled), conflict);
    assert.equal(await statusOf(cancelled), "CANCELLED");

    console.log("SQLite signing finalization passed");
  } finally {
    await prisma.$disconnect();
    await rm(directory, { recursive: true, force: true });
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
