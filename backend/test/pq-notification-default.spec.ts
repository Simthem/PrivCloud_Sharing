import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

test("Team notifications default to the hybrid ML-KEM envelope", () => {
  assert.match(
    read("prisma/schema.prisma"),
    /pqNotificationEncryptionEnabled\s+Boolean\s+@default\(true\)/,
  );
});

test("the migration enables existing Teams but keeps an explicit opt-out", () => {
  const migration = read(
    "prisma/migrations/20261211120000_team_pq_notification_default/migration.sql",
  );
  assert.match(
    migration,
    /"pqNotificationEncryptionEnabled" BOOLEAN NOT NULL DEFAULT true|ALTER COLUMN "pqNotificationEncryptionEnabled" SET DEFAULT true/,
  );
  assert.match(
    migration,
    /UPDATE "Team" SET "pqNotificationEncryptionEnabled" = true\s+WHERE "pqNotificationEncryptionEnabled" = false\s+AND NOT EXISTS/,
  );
  assert.match(migration, /log\."action" = 'TEAM_SETTINGS_CHANGE'/);
  assert.match(
    migration,
    new RegExp(
      `LIKE '%${JSON.stringify({ pqNotificationEncryptionEnabled: false }).slice(1, -1)}%'`,
    ),
  );
});
