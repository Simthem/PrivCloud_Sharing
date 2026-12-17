import { assertSigningResultContent } from "src/file/content-scheme.util";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { appendSignatureAuditEvent } from "./signing-audit.util";
import { EmailService } from "src/email/email.service";
import { FileService } from "src/file/file.service";
import { ConfigService } from "src/config/config.service";
import { PdfSigningService } from "./pdf-signing.service";
import { deliverSigningCompletionEmails } from "./signing-mail.util";
import { signingLanguage } from "./signing-language";
import { TeamNotificationService } from "src/teamNotification/teamNotification.service";
import * as crypto from "crypto";
import { SigningEvidenceService } from "./signing-evidence.service";
import {
  buildSignerContribution,
  reconcileSignerContribution,
} from "./signing-evidence.util";

const MAX_DIGEST_SEALS = 3;

@Injectable()
export class SigningE2EService {
  private readonly logger = new Logger(SigningE2EService.name);
  private readonly finalizing = new Set<string>();

  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    private fileService: FileService,
    private configService: ConfigService,
    private pdfSigningService: PdfSigningService,
    private teamNotificationService: TeamNotificationService,
    private signingEvidenceService: SigningEvidenceService,
  ) {}

  private assertSourceAvailable(document: {
    fileId?: string | null;
    fileDeletedAt?: Date | null;
  }) {
    if (document.fileDeletedAt || document.fileId === null) {
      throw new NotFoundException(
        "The source file was deleted; E2E finalization is no longer available",
      );
    }
  }

  /** Generate only the certificate page. The clear source PDF remains client-side. */
  async generateE2ECertificatePage(
    documentId: string,
    userId: string,
    documentHash: string,
  ): Promise<Buffer> {
    const doc = await this.prisma.signatureDocument.findFirst({
      where: { id: documentId, creatorId: userId },
      include: { recipients: { where: { role: "SIGNER" } } },
    });

    if (!doc) throw new NotFoundException("Document not found");
    this.assertSourceAvailable(doc);
    if (!doc.isE2EEncrypted)
      throw new BadRequestException("Not an E2E document");
    if (doc.status !== "AWAITING_FINALIZATION") {
      throw new BadRequestException(
        `Document status is "${doc.status}", expected "AWAITING_FINALIZATION"`,
      );
    }

    const allSigned = doc.recipients.every((r) => r.status === "SIGNED");
    if (!allSigned) {
      throw new BadRequestException("Not all signers have signed yet");
    }

    const certPage = await this.pdfSigningService.generateCertificatePage({
      documentId: doc.id,
      fileName: doc.fileName,
      language: signingLanguage(doc.language),
      signedAt: new Date(),
      signers: doc.recipients.map((r) => ({
        name: r.name,
        email: r.email,
        signedAt: r.signedAt!,
        signatureType: r.signatureType || "N/A",
        authenticationMethod: r.authenticationMethod,
        identityVerificationMethod: r.identityVerificationMethod,
        signingIntentHash: r.signingIntentHash,
        signedDocumentHash: r.signedDocumentHash,
        webauthnUserVerified: r.webauthnUserVerified,
        accountAssigned: Boolean(r.userId),
        transactionBound: Boolean(r.webauthnTransactionManifest),
        evidenceId: r.evidenceId,
        forensicRecordSha256: r.forensicRecordSha256,
      })),
      documentHash,
      signatureLevel: doc.signatureLevel,
      browserRendered: true,
    });

    this.logger.log(
      `E2E certificate page generated without source PDF for ${documentId}`,
    );
    return certPage;
  }

  /** Sign only the SHA-256 digest of the client-prepared PDF ByteRange. */
  async signE2EDigest(
    documentId: string,
    userId: string,
    digest: Buffer,
    sourceDocumentHash?: string,
  ): Promise<Buffer> {
    const doc = await this.prisma.signatureDocument.findFirst({
      where: { id: documentId, creatorId: userId },
      include: {
        recipients: { where: { role: "SIGNER" } },
        fields: { include: { fieldValues: true } },
      },
    });

    if (!doc) throw new NotFoundException("Document not found");
    this.assertSourceAvailable(doc);
    if (!doc.isE2EEncrypted)
      throw new BadRequestException("Not an E2E document");
    if (doc.status !== "AWAITING_FINALIZATION") {
      throw new BadRequestException(
        `Document status is "${doc.status}", expected "AWAITING_FINALIZATION"`,
      );
    }
    if (!doc.recipients.every((recipient) => recipient.status === "SIGNED")) {
      throw new BadRequestException("Not all signers have signed yet");
    }
    await this.assertContributionsMatchSignedManifests(doc, sourceDocumentHash);
    // The platform cannot see an encrypted document: it seals the digest it
    // is given, a few times for retries, never on demand.
    const sealed = await this.prisma.signatureAuditEvent.count({
      where: { documentId, eventType: "PADES_DIGEST_SIGNED" },
    });
    if (sealed >= MAX_DIGEST_SEALS) {
      throw new ConflictException(
        "This document was already sealed. Contact the administrator",
      );
    }

    const cms = await this.pdfSigningService.signDigest(digest, {
      scope: "pdf-seal",
      documentId,
    });
    await this.createAuditEvent(
      documentId,
      "PADES_DIGEST_SIGNED",
      userId,
      undefined,
      undefined,
      JSON.stringify({ algorithm: "SHA-256", digest: digest.toString("hex") }),
    );

    this.logger.log(`E2E detached PAdES CMS created for ${documentId}`);
    return cms;
  }

  /**
   * E2E Step 2: Store the re-encrypted signed PDF and mark COMPLETED.
   * The client re-encrypts the PAdES-signed PDF and sends it here for storage.
   */
  async storeE2EFinal(
    documentId: string,
    userId: string,
    encryptedPdfBuffer: Buffer,
    finalDocumentHash: string,
    sourceDocumentHash?: string,
  ) {
    const doc = await this.prisma.signatureDocument.findFirst({
      where: { id: documentId, creatorId: userId },
      include: {
        recipients: { where: { role: "SIGNER" } },
        fields: { include: { fieldValues: true } },
      },
    });

    if (!doc) throw new NotFoundException("Document not found");
    this.assertSourceAvailable(doc);
    if (!doc.isE2EEncrypted)
      throw new BadRequestException("Not an E2E document");
    assertSigningResultContent(documentId, encryptedPdfBuffer);
    if (doc.status !== "AWAITING_FINALIZATION") {
      throw new BadRequestException(
        `Document status is "${doc.status}", expected "AWAITING_FINALIZATION"`,
      );
    }

    const allSigned = doc.recipients.every((r) => r.status === "SIGNED");
    if (!allSigned) {
      throw new BadRequestException("Not all signers have signed yet");
    }
    await this.assertContributionsMatchSignedManifests(doc, sourceDocumentHash);

    const padesSignature = await this.prisma.signatureAuditEvent.findFirst({
      where: { documentId, eventType: "PADES_DIGEST_SIGNED" },
      select: { id: true },
    });
    if (!padesSignature) {
      throw new BadRequestException(
        "PAdES digest signature is required before finalization",
      );
    }

    await this.finalizeOnce(
      documentId,
      doc.fileName,
      encryptedPdfBuffer,
      finalDocumentHash,
    );

    await this.createAuditEvent(documentId, "COMPLETED", "client-e2e");

    // Finalization is durable before any device delivery is attempted.
    try {
      const recipients = await this.prisma.signatureRecipient.findMany({
        where: { documentId },
        select: { userId: true, teamCompletionNotification: true },
      });
      const targets = Array.from(
        new Map(
          recipients
            .filter(
              (recipient) =>
                recipient.userId && recipient.userId !== doc.creatorId,
            )
            .map((recipient) => [recipient.userId!, recipient]),
        ).values(),
      );
      const results = await Promise.allSettled(
        targets.map((recipient) =>
          this.teamNotificationService.notifySignatureCompletion({
            userId: recipient.userId!,
            documentTeamId: doc.teamId,
            actorId: doc.creatorId,
            encryptedMetadata: recipient.teamCompletionNotification,
          }),
        ),
      );
      if (results.some((result) => result.status === "rejected"))
        this.logger.error("E2E completion notification failed");
    } catch {
      this.logger.error("E2E completion notification failed");
    }

    // Log team activity
    if (doc.teamId) {
      this.logger.log(
        `Logging SIGNATURE_COMPLETE (E2E) for team ${doc.teamId}`,
      );
      this.prisma.teamAccessLog
        .create({
          data: {
            teamId: doc.teamId,
            action: "SIGNATURE_COMPLETE",
            actorEmail: "system",
            actorName: "Finalisation E2E client",
            fileName: doc.fileName,
          },
        })
        .catch(() =>
          this.logger.error("Failed to log SIGNATURE_COMPLETE (E2E)"),
        );
    }

    try {
      const [allRecipients, creator, baseUrl] = await Promise.all([
        this.prisma.signatureRecipient.findMany({ where: { documentId } }),
        this.prisma.user.findUnique({ where: { id: doc.creatorId } }),
        Promise.resolve(this.configService.get("general.appUrl")),
      ]);
      await deliverSigningCompletionEmails({
        fileName: doc.fileName,
        language: signingLanguage(doc.language),
        documentUrl: `${baseUrl}/signing/${documentId}`,
        teamId: doc.teamId,
        creator,
        recipients: allRecipients,
        sendMail: (email, subject, body) =>
          this.emailService.sendSigningMail(email, subject, body),
        onFailure: () =>
          this.logger.error("E2E completion email delivery failed"),
      });
    } catch {
      this.logger.error("Failed to prepare E2E completion emails");
    }

    this.logger.log(`Document ${documentId} finalized (E2E client-side)`);
    return { status: "COMPLETED" };
  }

  /**
   * One finalization at a time: the stored file, its evidence and the status
   * always describe the same document. No transaction spans it, the audit
   * events open their own and SQLite has a single connection.
   */
  private async finalizeOnce(
    documentId: string,
    fileName: string,
    encryptedPdfBuffer: Buffer,
    finalDocumentHash: string,
  ) {
    if (this.finalizing.has(documentId)) {
      throw new ConflictException("This document is already being finalized");
    }
    this.finalizing.add(documentId);
    try {
      const current = await this.prisma.signatureDocument.findUnique({
        where: { id: documentId },
        select: { status: true },
      });
      if (current?.status !== "AWAITING_FINALIZATION") {
        throw new ConflictException("This document is already finalized");
      }
      await this.storeFinalDocument(
        documentId,
        fileName,
        encryptedPdfBuffer,
        finalDocumentHash,
      );
    } finally {
      this.finalizing.delete(documentId);
    }
  }

  private async storeFinalDocument(
    documentId: string,
    fileName: string,
    encryptedPdfBuffer: Buffer,
    finalDocumentHash: string,
  ) {
    const signedKey = `signed/${documentId}/${fileName}`;
    await this.fileService.storeFileByKey(signedKey, encryptedPdfBuffer);
    await this.createAuditEvent(
      documentId,
      "FINAL_E2E_CONTAINER_STORED",
      "client-e2e",
      undefined,
      undefined,
      JSON.stringify({
        sha256: crypto
          .createHash("sha256")
          .update(encryptedPdfBuffer)
          .digest("hex"),
      }),
    );
    await this.signingEvidenceService.createFinalEvidence(
      documentId,
      encryptedPdfBuffer,
      finalDocumentHash,
    );
    // A request cancelled meanwhile stays cancelled.
    const completed = await this.prisma.signatureDocument.updateMany({
      where: { id: documentId, status: "AWAITING_FINALIZATION" },
      data: { status: "COMPLETED", signedFileKey: signedKey },
    });
    if (completed.count !== 1) {
      throw new ConflictException("This document can no longer be finalized");
    }
  }

  /**
   * Get signature data for all signers of a document.
   * Used by the client for E2E finalization (applying visual signatures).
   */
  async getSignaturesForFinalization(documentId: string, userId: string) {
    const doc = await this.prisma.signatureDocument.findFirst({
      where: { id: documentId, creatorId: userId, isE2EEncrypted: true },
      include: {
        recipients: {
          where: { role: "SIGNER", status: "SIGNED" },
          select: {
            id: true,
            name: true,
            email: true,
            signedAt: true,
            signatureData: true,
            signatureType: true,
            order: true,
            userId: true,
            signingIntentHash: true,
            signedDocumentHash: true,
            webauthnTransactionManifest: true,
          },
          orderBy: { order: "asc" },
        },
        fields: {
          include: {
            fieldValues: {
              include: {
                recipient: { select: { name: true, email: true } },
              },
            },
          },
        },
      },
    });

    if (!doc) throw new NotFoundException("Document not found");
    this.assertSourceAvailable(doc);
    if (doc.status !== "AWAITING_FINALIZATION") {
      throw new BadRequestException("Document is not awaiting finalization");
    }

    return {
      documentId: doc.id,
      fileName: doc.fileName,
      addApprovalField: doc.addApprovalField,
      addApprovalMention: doc.addApprovalMention,
      addInitials: doc.addInitials,
      initialsPlacement: doc.initialsPlacement,
      initialsIncludeSignaturePage: doc.initialsIncludeSignaturePage,
      signaturePage: doc.signaturePage,
      watermarkPage: doc.watermarkPage,
      pageRotations: doc.pageRotations,
      signatureLevel: doc.signatureLevel,
      language: signingLanguage(doc.language),
      signers: doc.recipients,
      fields: doc.fields,
    };
  }

  /**
   * The requester's browser rebuilds the final PDF from the decrypted source.
   * Before sealing, every signer's applied contribution and the source hash
   * reported by the requester must match the manifest that signer approved.
   */
  private async assertContributionsMatchSignedManifests(
    doc: {
      id: string;
      signatureLevel: string;
      recipients: Array<{
        id: string;
        name: string;
        status: string;
        userId: string | null;
        signatureType: string | null;
        signatureData: string | null;
        signingIntentHash: string | null;
        webauthnTransactionManifest: string | null;
      }>;
      fields: Array<{
        fieldValues: Array<{
          recipientId: string;
          fieldId: string;
          value: string;
        }>;
      }>;
    },
    sourceDocumentHash: string | undefined,
  ) {
    if (doc.signatureLevel !== "REINFORCED") return;
    if (!sourceDocumentHash) {
      throw new BadRequestException(
        "The SHA-256 hash of the decrypted source document is required",
      );
    }
    const problems: string[] = [];
    for (const recipient of doc.recipients) {
      // Signed before manifests were persisted, nothing to reconcile.
      if (!recipient.webauthnTransactionManifest) continue;
      problems.push(
        ...reconcileSignerContribution({
          manifestJson: recipient.webauthnTransactionManifest,
          signingIntentHash: recipient.signingIntentHash,
          documentId: doc.id,
          recipientId: recipient.id,
          signerAccountId: recipient.userId,
          sourceSha256: sourceDocumentHash,
          contribution: buildSignerContribution({
            signatureType: recipient.signatureType,
            signatureData: recipient.signatureData,
            fieldValues: doc.fields.flatMap((field) =>
              field.fieldValues.filter(
                (value) => value.recipientId === recipient.id,
              ),
            ),
          }),
        }).map((problem) => `${recipient.name}: ${problem}`),
      );
    }
    if (problems.length > 0) {
      await this.createAuditEvent(
        doc.id,
        "EVIDENCE_RECONCILIATION_FAILED",
        "system",
        undefined,
        undefined,
        JSON.stringify({ problems }),
      );
      throw new ConflictException(
        `Signer contributions do not match the signed manifests: ${problems.join(", ")}`,
      );
    }
  }

  private async createAuditEvent(
    documentId: string,
    eventType: string,
    actor: string,
    ipAddress?: string,
    userAgent?: string,
    metadata?: string,
  ) {
    await appendSignatureAuditEvent(this.prisma, {
      documentId,
      eventType,
      actor,
      ipAddress,
      userAgent,
      metadata,
    });
  }
}
