import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { AccessGrantService } from "src/crypto/grant.service";
import {
  GRANT_ALGORITHM_HYBRID,
  GRANT_ALGORITHM_X25519,
  UpgradeAccessGrantsDTO,
} from "src/crypto/dto/crypto.dto";

type Row = Record<string, unknown> & { id: string };
type Where = Record<string, unknown>;

const b64 = (bytes: number, fill: number) =>
  Buffer.alloc(bytes, fill).toString("base64url");

const classical = (id: string, userId = "user-1"): Row => ({
  id,
  userId,
  status: "ACTIVE",
  algorithm: GRANT_ALGORITHM_X25519,
  kemCiphertext: null,
  encryptedFileKey: b64(48, 1),
  ephemeralPublicKey: b64(32, 2),
  nonce: b64(12, 3),
  teamFileId: `file-${id}`,
  fileId: null,
  shareId: null,
});

const upgradeOf = (row: Row, overrides: Record<string, string> = {}) => ({
  id: row.id,
  previousEncryptedFileKey: row.encryptedFileKey as string,
  previousEphemeralPublicKey: row.ephemeralPublicKey as string,
  previousNonce: row.nonce as string,
  encryptedFileKey: b64(48, 4),
  ephemeralPublicKey: b64(32, 5),
  nonce: b64(12, 6),
  kemCiphertext: b64(1088, 7),
  ...overrides,
});

function harness(
  rows: Row[],
  {
    hasPqKey = true,
    unreadable = [] as string[],
  }: { hasPqKey?: boolean; unreadable?: string[] } = {},
) {
  const matches = (row: Row, where: Where) =>
    Object.entries(where).every(([key, value]) =>
      key === "id" && value && typeof value === "object"
        ? row.id > (value as { gt: string }).gt
        : row[key] === value,
    );
  const prisma = {
    userPQKey: { findFirst: async () => (hasPqKey ? { id: "pq" } : null) },
    accessGrant: {
      findMany: async ({ where, take }: { where: Where; take: number }) =>
        rows
          .filter((row) => matches(row, where))
          .sort((a, b) => a.id.localeCompare(b.id))
          .slice(0, take),
      findFirst: async ({ where }: { where: Where }) =>
        rows.find((row) => matches(row, where)) ?? null,
      updateMany: async ({ where, data }: { where: Where; data: Where }) => {
        const hits = rows.filter((row) => matches(row, where));
        for (const row of hits) Object.assign(row, data);
        return { count: hits.length };
      },
    },
  };
  const service = new AccessGrantService(prisma as never);
  Object.assign(service, {
    logger: { log: () => undefined },
    canReadGrant: async (_userId: string, grant: { teamFileId: string }) =>
      !unreadable.includes(grant.teamFileId),
  });
  return service;
}

test("lists the readable classical grants of the recipient page by page", async () => {
  const rows = Array.from({ length: 52 }, (_, index) =>
    classical(`g${String(index).padStart(2, "0")}`),
  );
  rows.push({ ...classical("h1"), algorithm: GRANT_ALGORITHM_HYBRID });
  rows.push(classical("o1", "user-2"));
  rows.push({ ...classical("r1"), status: "REVOKED" });
  const service = harness(rows, { unreadable: ["file-g01"] });

  const first = await service.getMyClassicalGrants("user-1");
  assert.equal(first.grants.length, 49);
  assert.equal(first.next, "g49");
  assert.equal(first.grants[0].id, "g00");
  assert.equal("teamFileId" in first.grants[0], false);

  const second = await service.getMyClassicalGrants(
    "user-1",
    first.next ?? undefined,
  );
  assert.deepEqual(
    second.grants.map(({ id }) => id),
    ["g50", "g51"],
  );
  assert.equal(second.next, null);
});

test("replaces only the classical wrap the recipient read", async () => {
  const grant = classical("g1");
  const service = harness([grant]);
  const upgrade = upgradeOf(grant);

  assert.deepEqual(
    await service.upgradeMyGrants("user-1", { grants: [upgrade] }),
    { upgraded: 1, skipped: 0 },
  );
  assert.equal(grant.algorithm, GRANT_ALGORITHM_HYBRID);
  assert.equal(grant.kemCiphertext, upgrade.kemCiphertext);
  assert.equal(grant.encryptedFileKey, upgrade.encryptedFileKey);
  assert.equal(grant.status, "ACTIVE");

  const replay = await service.upgradeMyGrants("user-1", {
    grants: [upgradeOf(classical("g1"), { encryptedFileKey: b64(48, 9) })],
  });
  assert.deepEqual(replay, { upgraded: 0, skipped: 1 });
  assert.equal(grant.encryptedFileKey, upgrade.encryptedFileKey);
});

test("leaves grants changed meanwhile, of other accounts, unreadable or of another size", async () => {
  const stale = classical("g1");
  const foreign = classical("g2", "user-2");
  const hidden = classical("g3");
  const resized = classical("g4");
  const before = [stale, foreign, hidden, resized].map((row) => ({ ...row }));
  const service = harness([stale, foreign, hidden, resized], {
    unreadable: ["file-g3"],
  });

  const result = await service.upgradeMyGrants("user-1", {
    grants: [
      upgradeOf(stale, { previousNonce: b64(12, 8) }),
      upgradeOf(foreign),
      upgradeOf(hidden),
      upgradeOf(resized, { encryptedFileKey: b64(64, 4) }),
    ],
  });

  assert.deepEqual(result, { upgraded: 0, skipped: 4 });
  assert.deepEqual([stale, foreign, hidden, resized], before);
});

test("an account without an ML-KEM key cannot upgrade", async () => {
  const service = harness([classical("g1")], { hasPqKey: false });
  await assert.rejects(
    service.upgradeMyGrants("user-1", { grants: [upgradeOf(classical("g1"))] }),
    BadRequestException,
  );
});

test("an upgrade request is bounded and needs a well-formed ML-KEM ciphertext", async () => {
  const errors = async (grants: unknown[]) =>
    validate(plainToInstance(UpgradeAccessGrantsDTO, { grants }));
  const valid = {
    ...upgradeOf(classical("g1")),
    id: "6f1c2b8e-3a4d-4e5f-8a9b-0c1d2e3f4a5b",
  };

  assert.equal((await errors([valid])).length, 0);
  assert.notEqual((await errors(Array(51).fill(valid))).length, 0);
  assert.notEqual(
    (await errors([{ ...valid, kemCiphertext: b64(1000, 7) }])).length,
    0,
  );
  assert.notEqual((await errors([{ ...valid, id: "../g1" }])).length, 0);
});
