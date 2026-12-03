import { RecipientKeyEnvelopesDTO } from "./dto/recipient-key-envelopes.dto";
import {
  BadRequestException,
  Body,
  ForbiddenException,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Ip,
  Param,
  Post,
  Query,
  Headers,
  UseGuards,
  Res,
  Req,
} from "@nestjs/common";
import { Request, Response } from "express";
import { User } from "@prisma/client";
import { RegistrationResponseJSON } from "@simplewebauthn/server";
import { hours, minutes, Throttle } from "@nestjs/throttler";
import { GetUser } from "src/auth/decorator/getUser.decorator";
import { JwtGuard } from "src/auth/guard/jwt.guard";
import { OptionalJwtGuard } from "src/auth/guard/optionalJwt.guard";
import { AdministratorGuard } from "src/auth/guard/isAdmin.guard";
import {
  STEP_UP_COOKIE,
  STEP_UP_COOKIE_PATH,
  STEP_UP_TTL_MS,
  StepUpService,
} from "src/auth/stepUp.service";
import { SafeIdPipe } from "src/share/pipe/safeId.pipe";
import { SigningService } from "./signing.service";
import { SigningDownloadService } from "./signing-download.service";
import { SigningE2EService } from "./signing-e2e.service";
import { SigningWebAuthnService } from "./signing-webauthn.service";
import { SigningEvidenceService } from "./signing-evidence.service";
import { CreateSignatureRequestDTO } from "./dto/createSignatureRequest.dto";
import {
  SignDocumentDTO,
  RejectDocumentDTO,
  PrepareE2ECertificateDTO,
  SignE2EDigestDTO,
  CheckReinforcedEligibilityDTO,
  FinalizeE2EDTO,
  PreparePasskeyActionDTO,
  VerifyPasskeyRegistrationDTO,
  StoreRecipientE2EKeyDTO,
  VerifySigningEmailOtpDTO,
} from "./dto/signDocument.dto";
import {
  SIGNING_EMAIL_SESSION_COOKIE,
  SIGNING_EMAIL_SESSION_TTL_MS,
  presentedSigningEmailSession,
} from "./signing-email-session.util";
import { ConfigService } from "src/config/config.service";

@Controller("signing")
export class SigningController {
  constructor(
    private signingService: SigningService,
    private signingDownloadService: SigningDownloadService,
    private signingE2EService: SigningE2EService,
    private signingWebAuthnService: SigningWebAuthnService,
    private signingEvidenceService: SigningEvidenceService,
    private stepUp: StepUpService,
    private configService: ConfigService,
  ) {}

  private setPublicSigningHeaders(res: Response) {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
  }

  // =========================================================================
  // AUTHENTICATED ENDPOINTS (document creator)
  // =========================================================================

  /**
   * Create a new signature request for a PDF file.
   */
  @Post("request")
  @UseGuards(JwtGuard)
  async createSignatureRequest(
    @Body() dto: CreateSignatureRequestDTO,
    @GetUser() user: User,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.createSignatureRequest(dto, user);
  }

  /**
   * Get all signature documents created by the current user.
   */
  /** Which recipients can sign at the reinforced level, checked before sending. */
  @Post("recipients/reinforced-eligibility")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 30, ttl: minutes(1) } })
  async checkReinforcedEligibility(@Body() dto: CheckReinforcedEligibilityDTO) {
    return this.signingService.checkReinforcedEligibility(dto.emails);
  }

  @Post("recipients/encryption-targets")
  @UseGuards(JwtGuard)
  @Header("Cache-Control", "private, no-store")
  // Account identifiers by address: asked when a request is sent, not typed.
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  async getRecipientEncryptionTargets(
    @Body() dto: CheckReinforcedEligibilityDTO,
    @GetUser() user: User,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.getRecipientEncryptionTargets(dto.emails);
  }

  @Post("documents/:id/encryption-targets")
  @UseGuards(JwtGuard)
  @Header("Cache-Control", "private, no-store")
  @Throttle({ default: { limit: 30, ttl: minutes(1) } })
  async getDocumentEncryptionTargets(
    @Param("id") id: string,
    @GetUser() user: User,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.getDocumentEncryptionTargets(id, user.id);
  }

  @Post("documents/:id/key-envelopes")
  @UseGuards(JwtGuard)
  @Header("Cache-Control", "private, no-store")
  @Throttle({ default: { limit: 30, ttl: minutes(1) } })
  async storeRecipientKeyEnvelopes(
    @Param("id") id: string,
    @Body() dto: RecipientKeyEnvelopesDTO,
    @GetUser() user: User,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.storeRecipientKeyEnvelopes(id, user.id, dto);
  }

  @Get("documents")
  @UseGuards(JwtGuard)
  async getMyDocuments(@GetUser() user: User) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.getMyDocuments(user.id);
  }

  /**
   * Get documents where the current user is a recipient (signed or to sign).
   */
  @Get("received")
  @Header("Cache-Control", "private, no-store")
  @UseGuards(JwtGuard)
  async getReceivedDocuments(@GetUser() user: User) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.getReceivedDocuments(user.id);
  }

  /**
   * Get all signature documents for a team.
   * Only team members can access this.
   */
  @Get("team/:teamId")
  @UseGuards(JwtGuard)
  async getTeamDocuments(
    @Param("teamId") teamId: string,
    @Query("page") page: string | undefined,
    @Query("limit") limit: string | undefined,
    @GetUser() user: User,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.getTeamDocuments(teamId, user.id, {
      page: page ? Number.parseInt(page, 10) : undefined,
      limit: limit ? Number.parseInt(limit, 10) : undefined,
    });
  }

  /**
   * Get a specific signature document with details.
   */
  @Get("documents/:id")
  @Header("Cache-Control", "private, no-store")
  @UseGuards(JwtGuard)
  async getDocument(@Param("id") id: string, @GetUser() user: User) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.getDocument(id, user.id);
  }

  /**
   * Cancel a pending signature request.
   */
  @Delete("documents/:id")
  @UseGuards(JwtGuard)
  async cancelDocument(@Param("id") id: string, @GetUser() user: User) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.cancelDocument(id, user.id);
  }

  /**
   * Send a reminder to pending signers.
   */
  @Post("documents/:id/remind")
  @UseGuards(JwtGuard)
  async sendReminder(@Param("id") id: string, @GetUser() user: User) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.sendReminder(id, user.id);
  }

  /**
   * Retry server-side finalization for a non-E2E document stuck in AWAITING_FINALIZATION.
   */
  @Post("documents/:id/retry-finalize")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 3, ttl: hours(1) } })
  async retryFinalize(@Param("id") id: string, @GetUser() user: User) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    return this.signingService.retryFinalize(id, user.id);
  }

  /**
   * Download the signed PDF.
   */
  @Get("documents/:id/download")
  @UseGuards(JwtGuard)
  async downloadSignedPdf(
    @Param("id") id: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.signingDownloadService.getSignedPdf(
      id,
      user.id,
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(fileName)}"`,
    );
    res.send(buffer);
  }

  /**
   * Download the original (encrypted) PDF for E2E finalization.
   */
  @Get("documents/:id/original")
  @UseGuards(JwtGuard)
  async downloadOriginalPdf(
    @Param("id") id: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingDownloadService.getOriginalPdfForOwner(id, user.id);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(fileName)}"`,
    );
    res.send(buffer);
  }

  /**
   * Get the audit trail for a document.
   */
  @Get("documents/:id/audit")
  @UseGuards(JwtGuard)
  async getAuditTrail(@Param("id") id: string, @GetUser() user: User) {
    return this.signingDownloadService.getAuditTrail(id, user.id);
  }

  @Get("documents/:id/evidence")
  @UseGuards(JwtGuard)
  async downloadEvidence(
    @Param("id") id: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingEvidenceService.getEvidenceEnvelope(id, user.id);
    this.sendJsonAttachment(res, buffer, fileName);
  }

  /**
   * Right of access: the caller's own forensic records for this request,
   * never those of the other parties.
   */
  @Get("documents/:id/forensic/me")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 10, ttl: minutes(10) } })
  async downloadOwnForensicRecords(
    @Param("id") id: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingEvidenceService.getOwnForensicRecords(id, user.id);
    this.sendJsonAttachment(res, buffer, fileName);
  }

  /** Complete forensic dossier, for an instance administrator only. */
  @Get("admin/documents/:id/forensic")
  @UseGuards(JwtGuard, AdministratorGuard)
  async downloadForensicEvidence(
    @Param("id") id: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingEvidenceService.getForensicEnvelopeForAdmin(
        id,
        user.email,
      );
    this.sendJsonAttachment(res, buffer, fileName);
  }

  /** Signing passkeys of the signed-in account. */
  @Get("passkeys")
  @UseGuards(JwtGuard)
  async listPasskeys(@GetUser() user: User) {
    return this.signingWebAuthnService.listPasskeys(user.id);
  }

  /** Removes one of the signed-in account's signing passkeys. */
  @Delete("passkeys/:id")
  @HttpCode(204)
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 10, ttl: minutes(10) } })
  async deletePasskey(@Param("id") id: string, @GetUser() user: User) {
    await this.signingWebAuthnService.deletePasskey(user.id, id);
  }

  @Get("admin/users/:userId/passkeys")
  @UseGuards(JwtGuard, AdministratorGuard)
  async listUserPasskeys(@Param("userId") userId: string) {
    return this.signingWebAuthnService.listPasskeys(userId);
  }

  /** Lets an account that lost every passkey enroll a new one. */
  @Delete("admin/users/:userId/passkeys")
  @UseGuards(JwtGuard, AdministratorGuard)
  async resetUserPasskeys(
    @Param("userId") userId: string,
    @GetUser() admin: User,
    @Req() request: Request,
  ) {
    await this.stepUp.consume(
      request,
      admin,
      `signing.passkeys.reset:${userId}`,
    );
    return this.signingWebAuthnService.resetPasskeys(userId, admin.email);
  }

  private sendJsonAttachment(res: Response, buffer: Buffer, fileName: string) {
    res.setHeader("Content-Type", "application/json");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(fileName)}"`,
    );
    res.setHeader("Content-Length", buffer.length);
    res.setHeader("Cache-Control", "no-store");
    res.send(buffer);
  }

  /**
   * Get signer data for E2E client-side finalization.
   */
  @Get("documents/:id/signatures")
  @UseGuards(JwtGuard)
  async getSignaturesForFinalization(
    @Param("id") id: string,
    @GetUser() user: User,
  ) {
    return this.signingE2EService.getSignaturesForFinalization(id, user.id);
  }

  /** Generate the certificate page without receiving the clear source PDF. */
  @Post("documents/:id/e2e-certificate-page")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 5, ttl: hours(1) } })
  async generateE2ECertificatePage(
    @Param("id") id: string,
    @GetUser() user: User,
    @Body() dto: PrepareE2ECertificateDTO,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");
    const certificatePage =
      await this.signingE2EService.generateE2ECertificatePage(
        id,
        user.id,
        dto.documentHash.toLowerCase(),
      );
    return { certificatePage: certificatePage.toString("base64") };
  }

  /** Sign the SHA-256 digest of a client-prepared PDF ByteRange. */
  @Post("documents/:id/sign-e2e-digest")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 5, ttl: hours(1) } })
  async signE2EDigest(
    @Param("id") id: string,
    @GetUser() user: User,
    @Body() dto: SignE2EDigestDTO,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");

    const cms = await this.signingE2EService.signE2EDigest(
      id,
      user.id,
      Buffer.from(dto.digest, "hex"),
      dto.sourceDocumentHash?.toLowerCase(),
    );
    return { cms: cms.toString("base64") };
  }

  /**
   * E2E Step 2: Store the re-encrypted signed PDF and mark COMPLETED.
   */
  @Post("documents/:id/finalize-e2e")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 5, ttl: hours(1) } })
  async finalizeE2E(
    @Param("id") id: string,
    @GetUser() user: User,
    @Body() dto: FinalizeE2EDTO,
  ) {
    if (!user?.id) throw new BadRequestException("Authentication required");

    const pdfBuffer = Buffer.from(dto.encryptedPdf, "base64");
    if (!pdfBuffer.length) {
      throw new BadRequestException("Empty PDF data");
    }

    return this.signingE2EService.storeE2EFinal(
      id,
      user.id,
      pdfBuffer,
      dto.finalDocumentHash.toLowerCase(),
      dto.sourceDocumentHash?.toLowerCase(),
    );
  }

  // =========================================================================
  // PUBLIC SIGNING ENDPOINTS (recipient via token)
  // =========================================================================

  /**
   * Get signing page data for a recipient.
   * Authentication is via the signing token (URL parameter).
   */
  @Get("sign/:token")
  @UseGuards(OptionalJwtGuard)
  async getSigningPage(
    @Param("token") token: string,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
    @GetUser() user?: User,
  ) {
    this.setPublicSigningHeaders(res);
    return this.signingService.getSigningPage(
      token,
      presentedSigningEmailSession(request),
      user?.id,
    );
  }

  /**
   * Keep the document key of an end-to-end encrypted request for the signer's
   * account, wrapped in the browser with that account's master key.
   */
  @Post("sign/:token/e2e-key")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 10, ttl: minutes(10) } })
  async storeRecipientE2EKey(
    @Param("token") token: string,
    @GetUser() user: User,
    @Body() dto: StoreRecipientE2EKeyDTO,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    return this.signingService.storeRecipientE2EKey(
      token,
      user,
      dto.wrappedKey,
    );
  }

  /** Send a short-lived code to the assigned address for a standard request. */
  @Post("sign/:token/email-otp/send")
  @Throttle({ default: { limit: 3, ttl: minutes(10) } })
  async sendSigningEmailOtp(
    @Param("token") token: string,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    return this.signingService.sendSigningEmailOtp(
      token,
      presentedSigningEmailSession(request),
    );
  }

  /** Prove current control of the assigned mailbox before standard signing. */
  @Post("sign/:token/email-otp/verify")
  @Throttle({ default: { limit: 10, ttl: minutes(10) } })
  async verifySigningEmailOtp(
    @Param("token") token: string,
    @Body() dto: VerifySigningEmailOtpDTO,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    const { verified, session } =
      await this.signingService.verifySigningEmailOtp(
        token,
        dto.code,
        ip,
        userAgent || "",
        presentedSigningEmailSession(request),
      );
    if (session) {
      // Only this link's routes receive it.
      res.cookie(SIGNING_EMAIL_SESSION_COOKIE, session, {
        path: `/api/signing/sign/${encodeURIComponent(token)}`,
        sameSite: "strict",
        secure: this.configService.get("general.secureCookies"),
        httpOnly: true,
        maxAge: SIGNING_EMAIL_SESSION_TTL_MS,
      });
    }
    return { verified };
  }

  /**
   * Stream the original PDF for preview - public, token-gated.
   */
  @Get("sign/:token/preview")
  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  async previewOriginalPdf(
    @Param("token") token: string,
    @Req() request: Request,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingDownloadService.getOriginalPdfForPreview(
        token,
        undefined,
        presentedSigningEmailSession(request),
      );
    this.setPublicSigningHeaders(res);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(fileName)}"`,
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  }

  /**
   * Preview a reinforced request after authenticating as the assigned account.
   */
  @Get("sign/:token/preview-authenticated")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 20, ttl: minutes(1) } })
  async previewOriginalPdfAuthenticated(
    @Param("token") token: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingDownloadService.getOriginalPdfForPreview(
        token,
        user.id,
      );
    this.setPublicSigningHeaders(res);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(fileName)}"`,
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  }

  /**
   * Download the signed PDF via signing token - public, available once COMPLETED.
   */
  @Get("sign/:token/download-signed")
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  async downloadSignedPdfPublic(
    @Param("token") token: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingDownloadService.getSignedPdfByToken(token);
    this.setPublicSigningHeaders(res);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(fileName)}"`,
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  }

  /** Download a reinforced result as the assigned authenticated account. */
  @Get("sign/:token/download-signed-authenticated")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  async downloadSignedPdfAuthenticated(
    @Param("token") token: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { buffer, fileName } =
      await this.signingDownloadService.getSignedPdfByToken(token, user.id);
    this.setPublicSigningHeaders(res);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(fileName)}"`,
    );
    res.setHeader("Content-Length", buffer.length);
    res.send(buffer);
  }

  /**
   * Begin passkey enrolment from the authenticated, assigned account. The new
   * passkey signs documents and signs in: the user confirms their identity
   * first, as before adding a passkey from the account settings.
   */
  @Post("sign/:token/passkey/register/options")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 5, ttl: minutes(10) } })
  async beginPasskeyRegistration(
    @Param("token") token: string,
    @GetUser() user: User,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    const recipientId =
      await this.signingWebAuthnService.assignedReinforcedRecipientId(
        token,
        user,
      );
    await this.stepUp.consume(
      request,
      user,
      `signing.passkey.enroll:${recipientId}`,
    );
    return this.signingWebAuthnService.beginRegistration(token, user);
  }

  /**
   * A code mailed to the request's address, for accounts that cannot confirm
   * the enrolment with a password or a fresh provider sign-in.
   */
  @Post("passkey-enrollment/:recipientId/code")
  @UseGuards(JwtGuard)
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: minutes(10) } })
  async sendPasskeyEnrollmentCode(
    @Param("recipientId", SafeIdPipe) recipientId: string,
    @GetUser() user: User,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    this.assertMailedCodeAllowed(user);
    return this.signingService.sendPasskeyEnrollmentCode(recipientId, user);
  }

  /** Spends that code for the confirmation the enrolment asks for. */
  @Post("passkey-enrollment/:recipientId/confirm")
  @UseGuards(JwtGuard)
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: minutes(10) } })
  async confirmPasskeyEnrollment(
    @Param("recipientId", SafeIdPipe) recipientId: string,
    @GetUser() user: User,
    @Body() dto: VerifySigningEmailOtpDTO,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    const scope = `signing.passkey.enroll:${recipientId}`;
    this.assertMailedCodeAllowed(user);
    try {
      await this.signingService.verifyPasskeyEnrollmentCode(
        recipientId,
        user,
        dto.code,
      );
    } catch (error) {
      this.stepUp.recordRefusal(user, scope);
      throw error;
    }
    const { value, expiresAt } = await this.stepUp.issue(user, scope, "email");
    res.cookie(STEP_UP_COOKIE, value, {
      path: STEP_UP_COOKIE_PATH,
      sameSite: "strict",
      secure: this.configService.get("general.secureCookies"),
      httpOnly: true,
      maxAge: STEP_UP_TTL_MS,
    });
    return { expiresAt };
  }

  // A mailed code would skip the authenticator app of an account that has one.
  private assertMailedCodeAllowed(user: User) {
    if (user.totpVerified) {
      throw new ForbiddenException(
        "Confirm with your password and authentication code",
      );
    }
  }

  /** Verify and persist a new signing passkey. */
  @Post("sign/:token/passkey/register/verify")
  @UseGuards(JwtGuard)
  @Throttle({ default: { limit: 5, ttl: minutes(10) } })
  async finishPasskeyRegistration(
    @Param("token") token: string,
    @GetUser() user: User,
    @Body() dto: VerifyPasskeyRegistrationDTO,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    return this.signingWebAuthnService.finishRegistration(
      token,
      user,
      dto.challengeId,
      dto.response as unknown as RegistrationResponseJSON,
    );
  }

  /** Create a fresh transaction-bound passkey challenge. */
  @Post("sign/:token/passkey/options")
  @Throttle({ default: { limit: 10, ttl: minutes(10) } })
  async beginPasskeyAction(
    @Param("token") token: string,
    @Body() dto: PreparePasskeyActionDTO,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    return this.signingWebAuthnService.beginAction(token, dto);
  }

  /**
   * Sign the document.
   */
  @Post("sign/:token/sign")
  @Throttle({ default: { limit: 5, ttl: minutes(1) } })
  async signDocument(
    @Param("token") token: string,
    @Body() dto: SignDocumentDTO,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    return this.signingService.signDocument(
      token,
      dto,
      ip,
      userAgent || "",
      presentedSigningEmailSession(request),
    );
  }

  /**
   * Reject the document.
   */
  @Post("sign/:token/reject")
  @Throttle({ default: { limit: 5, ttl: minutes(1) } })
  async rejectDocument(
    @Param("token") token: string,
    @Body() dto: RejectDocumentDTO,
    @Ip() ip: string,
    @Headers("user-agent") userAgent: string,
    @Req() request: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.setPublicSigningHeaders(res);
    return this.signingService.rejectDocument(
      token,
      dto,
      ip,
      userAgent || "",
      presentedSigningEmailSession(request),
    );
  }
}
