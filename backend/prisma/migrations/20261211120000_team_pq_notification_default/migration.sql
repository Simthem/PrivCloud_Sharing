-- Hybrid notification envelopes become the default. Every client already
-- opens them and members without an ML-KEM key keep X25519. A Team whose
-- administrator turned the option off keeps that choice.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Team" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "avatarKey" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "maxMembers" INTEGER NOT NULL DEFAULT 0,
    "maxShareSize" BIGINT NOT NULL DEFAULT 0,
    "totalStorageLimit" BIGINT NOT NULL DEFAULT 0,
    "storageUsed" BIGINT NOT NULL DEFAULT 0,
    "ownerId" TEXT NOT NULL,
    "reportEnabled" BOOLEAN NOT NULL DEFAULT true,
    "reportFrequency" TEXT NOT NULL DEFAULT 'WEEKLY',
    "keyVersion" INTEGER NOT NULL DEFAULT 1,
    "keyRotatedAt" DATETIME,
    "keyRotationIntervalDays" INTEGER NOT NULL DEFAULT 90,
    "keyRotationReminderDays" INTEGER NOT NULL DEFAULT 7,
    "lastKeyRotationReminderAt" DATETIME,
    "pqNotificationEncryptionEnabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Team_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Team" ("avatarKey", "createdAt", "description", "id", "isActive", "keyRotatedAt", "keyRotationIntervalDays", "keyRotationReminderDays", "keyVersion", "lastKeyRotationReminderAt", "maxMembers", "maxShareSize", "name", "ownerId", "pqNotificationEncryptionEnabled", "reportEnabled", "reportFrequency", "slug", "storageUsed", "totalStorageLimit", "updatedAt") SELECT "avatarKey", "createdAt", "description", "id", "isActive", "keyRotatedAt", "keyRotationIntervalDays", "keyRotationReminderDays", "keyVersion", "lastKeyRotationReminderAt", "maxMembers", "maxShareSize", "name", "ownerId", "pqNotificationEncryptionEnabled", "reportEnabled", "reportFrequency", "slug", "storageUsed", "totalStorageLimit", "updatedAt" FROM "Team";
DROP TABLE "Team";
ALTER TABLE "new_Team" RENAME TO "Team";
CREATE UNIQUE INDEX "Team_slug_key" ON "Team"("slug");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
UPDATE "Team" SET "pqNotificationEncryptionEnabled" = true
  WHERE "pqNotificationEncryptionEnabled" = false
    AND NOT EXISTS (
      SELECT 1 FROM "TeamAccessLog" log
      WHERE log."teamId" = "Team"."id"
        AND log."action" = 'TEAM_SETTINGS_CHANGE'
        AND log."metadata" LIKE '%"pqNotificationEncryptionEnabled":false%'
    );
