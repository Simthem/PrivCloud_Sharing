import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import * as fs from "fs";
import moment from "moment";
import { ConfigService } from "src/config/config.service";
import { FileService } from "src/file/file.service";
import { PrismaService } from "src/prisma/prisma.service";
import { ReverseShareService } from "src/reverseShare/reverseShare.service";
import { TeamAuditService } from "src/team/team-audit.service";
import { TeamService } from "src/team/team.service";
import { TeamExternalAuditService } from "src/teamExternal/team-external-audit.service";
import { TeamExternalService } from "src/teamExternal/team-external.service";
import {
  ABANDONED_UPLOAD_CLEANUP_CRON,
  getAbandonedUploadCutoff,
  getAbandonedUploadRetentionCutoff,
} from "src/share/upload-activity.util";
import { NEVER_EXPIRES_CUTOFF_DATE } from "src/utils/date.util";
import { appendSignatureAuditEvent } from "src/signing/signing-audit.util";
import { TrustedListMonitorService } from "src/signing/trusted-list-monitor.service";
import { SHARE_DIRECTORY } from "../constants";

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);
  private readonly runningJobs = new Set<string>();

  constructor(
    private prisma: PrismaService,
    private reverseShareService: ReverseShareService,
    private fileService: FileService,
    private teamAuditService: TeamAuditService,
    private teamService: TeamService,
    private config: ConfigService,
    private trustedListMonitor: TrustedListMonitorService,
    private teamExternalService: TeamExternalService,
    private teamExternalAudit: TeamExternalAuditService,
  ) {}

  /** Daily confirmation that the pinned TSA is still qualified, mailed to admins. */
  @Cron("40 6 * * *", { timeZone: "Europe/Paris" })
  async checkTsaTrustedList() {
    await this.runExclusive("checkTsaTrustedList", async () => {
      await this.trustedListMonitor.check();
    });
  }

  private signingEvidenceRetentionYears() {
    const configured = Number.parseInt(
      process.env.SIGNING_EVIDENCE_RETENTION_YEARS || "10",
      10,
    );
    return Number.isInteger(configured) && configured >= 1 && configured <= 30
      ? configured
      : 10;
  }

  private async runExclusive(jobName: string, job: () => Promise<void>) {
    const lockName = [
      "deleteExpiredShares",
      "deleteExpiredReverseShares",
      "deleteUnfinishedShares",
    ].includes(jobName)
      ? "share-cleanup"
      : jobName;

    if (this.runningJobs.has(lockName)) {
      this.logger.debug(`Skipped ${jobName}: the previous run is still active`);
      return;
    }
    this.runningJobs.add(lockName);
    try {
      await job();
    } finally {
      this.runningJobs.delete(lockName);
    }
  }

  @Cron("0 * * * *")
  async deleteExpiredShares() {
    await this.runExclusive("deleteExpiredShares", async () => {
      const expiredShares = await this.prisma.share.findMany({
        where: {
          expiration: {
            gte: NEVER_EXPIRES_CUTOFF_DATE,
            lt: new Date(),
          },
        },
      });

      let deletedShares = 0;
      for (const expiredShare of expiredShares) {
        try {
          await this.fileService.deleteAllFiles(
            expiredShare.id,
            expiredShare.storageProvider,
          );
        } catch {
          this.logger.warn("Failed to delete files for an expired share");
          // Retain the database reference when storage deletion failed.
          continue;
        }
        const deleted = await this.prisma.share.deleteMany({
          where: { id: expiredShare.id },
        });
        deletedShares += deleted.count;
      }

      if (deletedShares > 0) {
        this.logger.log(`Deleted ${deletedShares} expired shares`);
      }
    });
  }

  @Cron("0 * * * *")
  async deleteExpiredReverseShares() {
    await this.runExclusive("deleteExpiredReverseShares", async () => {
      // An ended link stays until its last received share has expired, as it
      // holds the key that opens them.
      const expiredReverseShares = await this.prisma.reverseShare.findMany({
        where: {
          shareExpiration: {
            gte: NEVER_EXPIRES_CUTOFF_DATE,
            lt: new Date(),
          },
          shares: { none: {} },
        },
      });

      for (const expiredReverseShare of expiredReverseShares) {
        await this.reverseShareService.remove(expiredReverseShare.id);
      }

      if (expiredReverseShares.length > 0) {
        this.logger.log(
          `Deleted ${expiredReverseShares.length} expired reverse shares`,
        );
      }
    });
  }

  @Cron(ABANDONED_UPLOAD_CLEANUP_CRON)
  async deleteUnfinishedShares() {
    await this.runExclusive("deleteUnfinishedShares", async () => {
      const inactivityCutoff = getAbandonedUploadCutoff();
      const retentionCutoff = getAbandonedUploadRetentionCutoff();
      const unfinishedShares = await this.prisma.share.findMany({
        where: {
          uploadLastActivityAt: { lt: inactivityCutoff },
          uploadCleanupStartedAt: null,
          uploadLocked: false,
        },
        include: { _count: { select: { files: true } } },
      });
      let deletedShares = 0;
      let relockedShares = 0;

      for (const unfinishedShare of unfinishedShares) {
        // An unlocked share that was completed previously is being edited, not
        // created. If that editing client disappeared, restore the last safe
        // access state instead of deleting the share and all of its old files.
        if (unfinishedShare.hasBeenCompleted) {
          const relocked = await this.prisma.share.updateMany({
            where: {
              id: unfinishedShare.id,
              hasBeenCompleted: true,
              uploadLocked: false,
              uploadCleanupStartedAt: null,
              uploadLastActivityAt: { lt: inactivityCutoff },
            },
            data: { uploadLocked: true },
          });
          if (relocked.count > 0) relockedShares++;
          continue;
        }

        // Committed files and an owner's S3 reservation stay resumable for
        // the retention period, then the upload counts as abandoned.
        const expired = unfinishedShare.uploadLastActivityAt < retentionCutoff;
        if (!expired) {
          if ((unfinishedShare._count?.files || 0) > 0) continue;
          if (
            unfinishedShare.creatorId &&
            unfinishedShare.storageProvider === "S3"
          )
            continue;
        }

        // Protect transfers still handled by an older pre-heartbeat process.
        // S3 multipart timestamps and local file mtimes remain authoritative
        // even when the old backend cannot update the Share row.
        try {
          if (
            !expired &&
            ((await this.fileService.hasPendingMultipartUpload(
              unfinishedShare.id,
              unfinishedShare.storageProvider,
            )) ||
              (await this.fileService.hasCompletedUploadData(
                unfinishedShare.id,
                unfinishedShare.storageProvider,
              )))
          )
            continue;
          const storageActivity =
            await this.fileService.getRecentUploadActivity(
              unfinishedShare.id,
              unfinishedShare.storageProvider,
              inactivityCutoff,
            );
          if (storageActivity) {
            await this.prisma.share.updateMany({
              where: {
                id: unfinishedShare.id,
                uploadLocked: false,
                uploadCleanupStartedAt: null,
                uploadLastActivityAt: { lt: inactivityCutoff },
              },
              data: { uploadLastActivityAt: new Date() },
            });
            continue;
          }
        } catch {
          // Fail closed: an unavailable storage probe must never turn into an
          // unverified destructive cleanup. Retry on the next five-minute run.
          this.logger.warn("Could not verify unfinished-share upload activity");
          continue;
        }

        // Claim cleanup atomically against heartbeats and upload requests. If
        // activity won the race after findMany, this update affects no row.
        const cleanupStartedAt = new Date();
        const claimed = await this.prisma.share.updateMany({
          where: {
            id: unfinishedShare.id,
            uploadLocked: false,
            uploadCleanupStartedAt: null,
            ...(expired
              ? {
                  hasBeenCompleted: false,
                  uploadLastActivityAt: { lt: retentionCutoff },
                }
              : {
                  uploadLastActivityAt: { lt: inactivityCutoff },
                  files: { none: {} },
                }),
          },
          data: { uploadCleanupStartedAt: cleanupStartedAt },
        });
        if (claimed.count === 0) continue;

        // Delete files FIRST, then DB record. If file deletion fails
        // the DB record survives and we can retry next cycle.
        try {
          if (
            !expired &&
            (await this.fileService.hasPendingMultipartUpload(
              unfinishedShare.id,
              unfinishedShare.storageProvider,
            ))
          ) {
            await this.prisma.share.updateMany({
              where: {
                id: unfinishedShare.id,
                uploadCleanupStartedAt: cleanupStartedAt,
              },
              data: { uploadCleanupStartedAt: null },
            });
            continue;
          }
          // Recheck S3 after the database claim. Completion can have raced the
          // first probe, or succeeded before its database response was lost.
          if (
            !expired &&
            (await this.fileService.hasCompletedUploadData(
              unfinishedShare.id,
              unfinishedShare.storageProvider,
            ))
          ) {
            await this.prisma.share.updateMany({
              where: {
                id: unfinishedShare.id,
                uploadCleanupStartedAt: cleanupStartedAt,
              },
              data: { uploadCleanupStartedAt: null },
            });
            continue;
          }
          await this.fileService.deleteAllFiles(
            unfinishedShare.id,
            unfinishedShare.storageProvider,
          );
        } catch {
          this.logger.warn("Failed to delete files for an unfinished share");
          await this.prisma.share.updateMany({
            where: {
              id: unfinishedShare.id,
              uploadCleanupStartedAt: cleanupStartedAt,
              uploadLocked: false,
            },
            data: { uploadCleanupStartedAt: null },
          });
          continue;
        }

        const deleted = await this.prisma.share.deleteMany({
          where: {
            id: unfinishedShare.id,
            uploadCleanupStartedAt: cleanupStartedAt,
            uploadLocked: false,
          },
        });
        if (deleted.count > 0) {
          deletedShares++;
        } else {
          await this.prisma.share.updateMany({
            where: {
              id: unfinishedShare.id,
              uploadCleanupStartedAt: cleanupStartedAt,
            },
            data: { uploadCleanupStartedAt: null },
          });
          this.logger.warn(
            "Cleanup claim changed before unfinished share deletion",
          );
        }
      }

      if (deletedShares > 0) {
        this.logger.log(`Deleted ${deletedShares} unfinished shares`);
      }
      if (relockedShares > 0) {
        this.logger.log(
          `Relocked ${relockedShares} abandoned share edits without deleting files`,
        );
      }
    });
  }

  @Cron("0 0 * * *")
  async deleteTemporaryFiles() {
    await this.runExclusive("deleteTemporaryFiles", async () => {
      let filesDeleted = 0;

      const shareDirectories = fs
        .readdirSync(SHARE_DIRECTORY, { withFileTypes: true })
        .filter((dirent) => dirent.isDirectory())
        .map((dirent) => dirent.name);

      for (const shareDirectory of shareDirectories) {
        const temporaryFiles = fs
          .readdirSync(`${SHARE_DIRECTORY}/${shareDirectory}`)
          .filter((file) => file.endsWith(".tmp-chunk"));

        for (const file of temporaryFiles) {
          const stats = fs.statSync(
            `${SHARE_DIRECTORY}/${shareDirectory}/${file}`,
          );
          const isOlderThanOneDay = moment(stats.mtime)
            .add(1, "day")
            .isBefore(moment());

          if (isOlderThanOneDay) {
            fs.rmSync(`${SHARE_DIRECTORY}/${shareDirectory}/${file}`);
            filesDeleted++;
          }
        }
      }

      this.logger.log(`Deleted ${filesDeleted} temporary files`);
    });
  }

  /**
   * Purge old S3 multipart uploads whose share no longer exists.
   * This catches uploads that the in-memory cleanup in S3FileService
   * cannot track because the process was restarted.
   */
  @Cron("30 */6 * * *")
  async cleanupStaleS3Multiparts() {
    await this.runExclusive("cleanupStaleS3Multiparts", async () => {
      try {
        await this.fileService.cleanupStaleS3Multiparts();
      } catch {
        this.logger.warn("S3 multipart cleanup failed");
      }
    });
  }

  /** Remove generated PDFs after their source file is deleted. */
  @Cron("20 * * * *")
  async cleanupDeletedSignatureArtifacts() {
    await this.runExclusive("cleanupDeletedSignatureArtifacts", async () => {
      const documents = await this.prisma.signatureDocument.findMany({
        where: {
          fileDeletedAt: { not: null },
          status: { not: "COMPLETED" },
          OR: [
            { signedFileKey: { not: null } },
            { certificatePageKey: { not: null } },
          ],
        },
        select: { id: true, signedFileKey: true, certificatePageKey: true },
        take: 100,
      });

      let cleaned = 0;
      for (const document of documents) {
        try {
          const keys = [
            document.signedFileKey,
            document.certificatePageKey,
          ].filter((key): key is string => Boolean(key));
          for (const key of new Set(keys)) {
            await this.fileService.deleteFileByKey(key);
          }
          await this.prisma.signatureDocument.updateMany({
            where: { id: document.id, fileDeletedAt: { not: null } },
            data: { signedFileKey: null, certificatePageKey: null },
          });
          cleaned++;
        } catch {
          this.logger.warn("Could not remove generated signing artifacts");
        }
      }
      if (cleaned > 0) {
        this.logger.log(
          `Removed generated artifacts for ${cleaned} deleted signature source(s)`,
        );
      }
    });
  }

  /**
   * Purge the copies rendered for external contractors once nobody may see
   * them: access revoked or expired, source file deleted, upload abandoned.
   */
  @Cron("50 * * * *")
  async purgeExternalPreviews() {
    await this.runExclusive("purgeExternalPreviews", async () => {
      const purged = await this.teamExternalService.purgeHiddenPreviews();
      if (purged > 0) {
        this.logger.log(`Purged ${purged} external contractor preview(s)`);
      }
    });
  }

  /**
   * Evidence of contractor copies: timestamps register entries the TSA could
   * not answer at once, anchors every journal that moved, and erases what is
   * older than the audit retention.
   */
  @Cron("55 * * * *")
  async sealExternalAudit() {
    await this.runExclusive("sealExternalAudit", async () => {
      await this.teamExternalAudit.timestampPendingIssuances();
      await this.teamExternalAudit.anchorChains();
      await this.teamExternalAudit.purge();
    });
  }

  /** Append one explicit, hash-chained deletion event to every tombstone. */
  @Cron("25 * * * *")
  async recordDeletedSignatureSources() {
    await this.runExclusive("recordDeletedSignatureSources", async () => {
      const documents = await this.prisma.signatureDocument.findMany({
        where: {
          fileDeletedAt: { not: null },
          auditTrail: { none: { eventType: "SOURCE_FILE_DELETED" } },
        },
        select: { id: true, fileDeletedAt: true },
        take: 100,
      });

      for (const document of documents) {
        await appendSignatureAuditEvent(this.prisma, {
          documentId: document.id,
          eventType: "SOURCE_FILE_DELETED",
          actor: "system",
          metadata: {
            sourceDeletedAt: document.fileDeletedAt?.toISOString(),
            evidenceRetentionYears: this.signingEvidenceRetentionYears(),
          },
        });
      }
    });
  }

  @Cron("1 * * * *")
  async deleteExpiredUnverifiedAccounts() {
    await this.runExclusive("deleteExpiredUnverifiedAccounts", async () => {
      // Deleting an account is irreversible, and an instance that cannot send
      // a verification link leaves its users no way to keep theirs. Blocking
      // at J+5 still applies and recovers on its own once SMTP is restored.
      if (!this.config.get("smtp.enabled")) {
        this.logger.warn(
          "Skipped the unverified-account cleanup: SMTP is not configured",
        );
        return;
      }
      const now = new Date();
      const deletionCutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
      const staleClaimCutoff = new Date(now.getTime() - 6 * 60 * 60 * 1000);
      const candidates = await this.prisma.user.findMany({
        where: {
          emailVerificationRequiredAt: { lte: deletionCutoff },
          emailVerifiedAt: null,
          // A team member is never deleted for an unverified address.
          teamMemberships: { none: { isActive: true } },
          OR: [
            { emailVerificationDeletionStartedAt: null },
            {
              emailVerificationDeletionStartedAt: {
                lte: staleClaimCutoff,
              },
            },
          ],
        },
        include: { shares: true },
      });

      let deletedAccounts = 0;
      for (const candidate of candidates) {
        const claimStartedAt = new Date();
        const claimed = await this.prisma.user.updateMany({
          where: {
            id: candidate.id,
            emailVerificationRequiredAt: { lte: deletionCutoff },
            emailVerifiedAt: null,
            teamMemberships: { none: { isActive: true } },
            ...(candidate.emailVerificationDeletionStartedAt
              ? {
                  emailVerificationDeletionStartedAt:
                    candidate.emailVerificationDeletionStartedAt,
                }
              : { emailVerificationDeletionStartedAt: null }),
          },
          data: {
            emailVerificationDeletionStartedAt: claimStartedAt,
          },
        });
        if (claimed.count !== 1) continue;

        try {
          // Keep the existing account-deletion ordering: remove physical share
          // data first, then rely on cascading foreign keys for database data.
          for (const share of candidate.shares) {
            await this.fileService.deleteAllFiles(share.id);
          }
        } catch {
          this.logger.warn(
            "Could not delete data for an expired unverified account",
          );
          await this.prisma.user.updateMany({
            where: {
              id: candidate.id,
              emailVerificationDeletionStartedAt: claimStartedAt,
              emailVerifiedAt: null,
            },
            data: { emailVerificationDeletionStartedAt: null },
          });
          continue;
        }

        const deleted = await this.prisma.user.deleteMany({
          where: {
            id: candidate.id,
            emailVerifiedAt: null,
            emailVerificationDeletionStartedAt: claimStartedAt,
          },
        });
        deletedAccounts += deleted.count;
      }

      if (deletedAccounts > 0) {
        this.logger.log(
          `Deleted ${deletedAccounts} account(s) left unverified for 14 days`,
        );
      }
    });
  }

  @Cron("1 * * * *")
  async deleteExpiredTokens() {
    await this.runExclusive("deleteExpiredTokens", async () => {
      const { count: refreshTokenCount } =
        await this.prisma.refreshToken.deleteMany({
          where: { expiresAt: { lt: new Date() } },
        });

      const { count: loginTokenCount } =
        await this.prisma.loginToken.deleteMany({
          where: { expiresAt: { lt: new Date() } },
        });

      const { count: resetPasswordTokenCount } =
        await this.prisma.resetPasswordToken.deleteMany({
          where: { expiresAt: { lt: new Date() } },
        });

      const { count: emailVerificationTokenCount } =
        await this.prisma.emailVerificationToken.deleteMany({
          where: { expiresAt: { lt: new Date() } },
        });

      const deletedTokensCount =
        refreshTokenCount +
        loginTokenCount +
        resetPasswordTokenCount +
        emailVerificationTokenCount;

      if (deletedTokensCount > 0) {
        this.logger.log(`Deleted ${deletedTokensCount} expired refresh tokens`);
      }
    });
  }

  /** Purge evidence only after the configured probative retention term. */
  @Cron("0 4 * * *")
  async purgeDeletedSignatureDocuments() {
    await this.runExclusive("purgeDeletedSignatureDocuments", async () => {
      const retentionYears = this.signingEvidenceRetentionYears();
      const cutoff = moment().subtract(retentionYears, "years").toDate();
      const documents = await this.prisma.signatureDocument.findMany({
        where: {
          fileDeletedAt: { not: null, lt: cutoff },
        },
        select: {
          id: true,
          signedFileKey: true,
          certificatePageKey: true,
          evidenceJsonKey: true,
          evidenceSignatureKey: true,
          forensicEvidenceKey: true,
          forensicEvidenceSignatureKey: true,
        },
        take: 100,
      });
      let purged = 0;
      for (const document of documents) {
        for (const key of new Set(
          [
            document.signedFileKey,
            document.certificatePageKey,
            document.evidenceJsonKey,
            document.evidenceSignatureKey,
            document.forensicEvidenceKey,
            document.forensicEvidenceSignatureKey,
          ].filter((value): value is string => Boolean(value)),
        )) {
          await this.fileService.deleteFileByKey(key);
        }
        const deleted = await this.prisma.signatureDocument.deleteMany({
          where: { id: document.id },
        });
        purged += deleted.count;
      }
      if (purged > 0) {
        this.logger.log(
          `Purged ${purged} signature evidence request(s) retained for ${retentionYears} years`,
        );
      }
    });
  }

  /** Send due Team compliance reports every morning (deduplicated in DB). */
  @Cron("15 7 * * *", { timeZone: "Europe/Paris" })
  async sendTeamAuditReports() {
    await this.runExclusive("sendTeamAuditReports", async () => {
      const result = await this.teamAuditService.dispatchScheduledReports();
      if (result.sent > 0) {
        this.logger.log(`Sent ${result.sent} automatic Team audit report(s)`);
      }
    });
  }

  /** Remind Team admins shortly before an assisted key rotation becomes due. */
  @Cron("30 7 * * *", { timeZone: "Europe/Paris" })
  async sendTeamKeyRotationReminders() {
    await this.runExclusive("sendTeamKeyRotationReminders", async () => {
      const result = await this.teamService.sendKeyRotationReminders();
      if (result.sent > 0) {
        this.logger.log(`Sent ${result.sent} Team key-rotation reminder(s)`);
      }
    });
  }
}
