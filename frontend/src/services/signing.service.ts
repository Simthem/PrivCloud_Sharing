import { sealSigningKey } from "../utils/signingKeyEnvelope.util";
import type { SigningKeyContext } from "../utils/signingKeyEnvelope.util";
import {
  contentV2FileId,
  isContentV2FileId,
} from "../utils/shareContentContext.util";
import { ContentIntegrityError } from "../utils/contentV2.util";
import api from "./api.service";
import { apiPathSegment } from "../utils/apiPath.util";
import { selectPqNotificationPublicKey } from "../utils/pqNotification.util";
import { buildSigningNotificationActions } from "../utils/signingNotification.util";
import teamService from "./team.service";
import {
  batchGetPublicKeys,
  encryptNotificationMetadata,
  isX25519Supported,
} from "./crypto.service";

export interface SignatureRequest {
  isRequester?: boolean;
  signingAction?: {
    recipientId: string;
    path: string;
    wrappedE2EKey?: string;
    isE2EEncrypted?: boolean;
    keyEnvelope?: SigningKeyContext & { ciphertext: string };
  } | null;
  id: string;
  emailDeliveryFailures?: number;
  title?: string;
  fileName: string;
  /** Language of the request: fr | en. */
  language?: string;
  message?: string;
  status: string;
  signatureLevel: string;
  isE2EEncrypted?: boolean;
  pageRotations?: { page: number; rotation: number }[] | null;
  teamId?: string;
  recipients: SignatureRecipient[];
  createdAt: string;
  completedAt?: string;
  fileId?: string | null;
  shareId?: string | null;
  auditTrail?: SignatureAuditEvent[];
  fileDeleted?: boolean;
  fileDeletedAt?: string;
  creator?: { id: string; username?: string; email: string };
}

export interface SignatureRecipient {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  order?: number;
  signedAt?: string;
  signingToken?: string;
  identityVerificationMethod?: string;
  identityVerifiedAt?: string;
  authenticationMethod?: string;
  signingIntentHash?: string;
  signedDocumentHash?: string;
  isCurrentUser?: boolean;
  wrappedE2EKey?: string;
  encryptedKeyEnvelope?: string;
  hasKeyEnvelope?: boolean;
}

export interface SignatureAuditEvent {
  id: string;
  createdAt: string;
  eventType: string;
  actor: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: string | null;
  eventHash?: string | null;
  reason?: string;
}

export interface SignatureFieldValue {
  id: string;
  value: string;
  fieldId: string;
  recipientId: string;
  recipient: { name: string; email: string };
}

/** What the creator reads to finalize an end-to-end encrypted document. */
export interface SigningFinalizationData {
  documentId: string;
  fileName: string;
  addApprovalField: boolean;
  addApprovalMention: boolean;
  addInitials: boolean;
  initialsPlacement: string;
  initialsIncludeSignaturePage: boolean;
  signaturePage: number | null;
  watermarkPage: number | null;
  pageRotations: { page: number; rotation: number }[] | null;
  signatureLevel: string;
  /** Language of the marks drawn on the PDF: fr | en. */
  language?: string;
  signers: {
    id: string;
    name: string;
    email: string;
    signedAt: string;
    signatureData: string | null;
    signatureType: string | null;
    order: number;
    userId: string | null;
    signingIntentHash: string | null;
    signedDocumentHash: string | null;
    webauthnTransactionManifest: string | null;
  }[];
  fields: {
    id: string;
    type: string;
    page: number;
    posX: number;
    posY: number;
    width: number;
    height: number;
    rotation: number;
    label: string | null;
    required: boolean;
    assignedRecipientId: string | null;
    fieldValues: SignatureFieldValue[];
  }[];
}

export interface SigningPageData {
  documentStatus: string;
  document: {
    id: string;
    fileName: string;
    message?: string;
    signatureLevel: string;
    addApprovalField?: boolean;
    isE2EEncrypted?: boolean;
    /** Language of the request: fr | en. */
    language?: string;
    /** Identity of an end-to-end encrypted source, never its share. */
    fileId?: string | null;
    pageRotations?: { page: number; rotation: number }[] | null;
    creator?: { username: string; email: string };
  };
  recipient: {
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
    emailVerified: boolean;
    identityVerificationMethod: string;
    identityVerifiedAt?: string;
    hasWrappedE2EKey?: boolean;
    /** Signed-in viewers only: the request is bound to their account. */
    assignedToViewer?: boolean;
  };
  fields: {
    id: string;
    type: string;
    page: number;
    posX: number;
    posY: number;
    width: number;
    height: number;
    label?: string | null;
    required: boolean;
  }[];
  requiresPasskey: boolean;
  requiresEmailVerification: boolean;
  emailVerificationCodePending: boolean;
  hasRegisteredPasskey: boolean;
  signingConsent: { version: string; text: string; sha256: string };
}

export interface CreateSignatureRequestPayload {
  id?: string;
  notificationCreatorId?: string;
  /** Client-only key embedded inside recipient-encrypted notification actions. */
  notificationE2EKey?: string;
  shareId: string;
  fileId: string;
  /**
   * Encrypted file names (FILE_META_V1) only: the real name, disclosed to the
   * server for this request so that signers see what they sign.
   */
  documentName?: string;
  message?: string;
  signatureLevel?: "STANDARD" | "REINFORCED";
  expiresAt?: string;
  addApprovalField?: boolean;
  addApprovalMention?: boolean;
  addInitials?: boolean;
  initialsPlacement?: "BOTTOM_LEFT" | "BOTTOM_CENTER_RIGHT" | "BOTTOM_RIGHT";
  initialsIncludeSignaturePage?: boolean;
  signaturePage?: number;
  watermarkPage?: number;
  pageRotations?: { page: number; rotation: number }[];
  isE2EEncrypted?: boolean;
  language?: "fr" | "en";
  sendE2EKeyByEmail?: boolean;
  e2eKey?: string;
  recipients: {
    name: string;
    email: string;
    role?: "SIGNER" | "APPROVER" | "CC";
    order?: number;
    signingToken?: string;
    teamInviteNotification?: string;
    encryptedKeyEnvelope?: string;
    keyEnvelopeUserId?: string;
    teamProgressNotification?: string;
    teamCompletionNotification?: string;
  }[];
  fields?: {
    assignedRecipientEmail?: string;
    type: "SIGNATURE" | "INITIALS" | "DATE" | "TEXT" | "APPROVAL";
    page: number;
    posX: number;
    posY: number;
    width: number;
    height: number;
    required?: boolean;
    label?: string;
  }[];
  teamId?: string;
}

// ============================================================
// Authenticated (document owner) endpoints
// ============================================================

const createRequest = async (
  data: CreateSignatureRequestPayload,
): Promise<SignatureRequest> => {
  const { notificationCreatorId, notificationE2EKey, ...request } = data;
  if (request.isE2EEncrypted && !request.id)
    request.id = contentV2FileId(crypto.randomUUID());
  const keyedRequest = await prepareRecipientKeyEnvelopes(
    request,
    notificationE2EKey,
  );
  const prepared = await prepareTeamSigningNotifications(
    keyedRequest,
    notificationCreatorId,
    notificationE2EKey,
  );
  const document = (await api.post("signing/request", prepared)).data;
  if (prepared.id && document.id !== prepared.id)
    throw new ContentIntegrityError("Signing document identity mismatch");
  assertSigningEncryption(document);
  return document;
};

type EncryptionTarget = { email: string; userId: string; recipientId?: string };

async function prepareRecipientKeyEnvelopes(
  request: Omit<CreateSignatureRequestPayload, "notificationCreatorId">,
  key?: string,
) {
  if (
    !request.isE2EEncrypted ||
    !key ||
    !request.recipients.some(
      (recipient) => (recipient.role ?? "SIGNER") === "SIGNER",
    )
  )
    return request;
  if (!(await isX25519Supported())) return request;
  if (!request.id)
    throw new ContentIntegrityError("Missing signing document identity");
  const emails = request.recipients
    .filter((recipient) => (recipient.role ?? "SIGNER") === "SIGNER")
    .map((recipient) => recipient.email);
  const targets: EncryptionTarget[] = (
    await api.post("signing/recipients/encryption-targets", { emails })
  ).data;
  const publicKeys = await batchGetPublicKeys([
    ...new Set(targets.map((target) => target.userId)),
  ]);
  const recipients = await Promise.all(
    request.recipients.map(async (recipient) => {
      if ((recipient.role ?? "SIGNER") !== "SIGNER") return recipient;
      const target = targets.find(
        (target) =>
          target.email.toLowerCase() === recipient.email.trim().toLowerCase(),
      );
      const publicKey = publicKeys.find(
        (entry) => entry.userId === target?.userId,
      );
      if (!target || !publicKey?.x25519) return recipient;
      // The envelope only adds a delivery path: the link and the mail still
      // carry the key, so a key that cannot be sealed never blocks the request.
      const encryptedKeyEnvelope = await sealSigningKey(
        key,
        {
          documentId: request.id!,
          fileId: request.fileId,
          recipientUserId: target.userId,
        },
        publicKey,
      ).catch(() => null);
      if (!encryptedKeyEnvelope) return recipient;
      return {
        ...recipient,
        keyEnvelopeUserId: target.userId,
        encryptedKeyEnvelope,
      };
    }),
  );
  return { ...request, recipients };
}

async function ensureRecipientKeyEnvelopes(
  document: SignatureRequest,
  key: string,
) {
  if (
    !document.isRequester ||
    !document.isE2EEncrypted ||
    !document.fileId ||
    !(await isX25519Supported())
  )
    return { stored: 0 };
  const targets: EncryptionTarget[] = (
    await api.post(
      `signing/documents/${apiPathSegment(document.id)}/encryption-targets`,
      {},
    )
  ).data;
  const publicKeys = await batchGetPublicKeys([
    ...new Set(targets.map((target) => target.userId)),
  ]);
  const recipients: {
    recipientId: string;
    userId: string;
    encryptedKeyEnvelope: string;
  }[] = [];
  for (const target of targets) {
    const publicKey = publicKeys.find(
      (entry) => entry.userId === target.userId,
    );
    if (!target.recipientId || !publicKey?.x25519) continue;
    const encryptedKeyEnvelope = await sealSigningKey(
      key,
      {
        documentId: document.id,
        fileId: document.fileId,
        recipientUserId: target.userId,
      },
      publicKey,
    ).catch(() => null);
    if (!encryptedKeyEnvelope) continue;
    recipients.push({
      recipientId: target.recipientId,
      userId: target.userId,
      encryptedKeyEnvelope,
    });
  }
  if (!recipients.length) return { stored: 0 };
  return (
    await api.post<{ stored: number }>(
      `signing/documents/${apiPathSegment(document.id)}/key-envelopes`,
      { recipients },
    )
  ).data;
}

/** Build recipient-specific PQ-hybrid notification actions in the browser. */
const prepareTeamSigningNotifications = async (
  request: Omit<CreateSignatureRequestPayload, "notificationCreatorId">,
  creatorUserId?: string,
  notificationE2EKey?: string,
): Promise<Omit<CreateSignatureRequestPayload, "notificationCreatorId">> => {
  if (!request.teamId || !creatorUserId || !globalThis.crypto?.randomUUID)
    return request;
  // The in-app notification is optional: without X25519 (older WebViews and
  // browsers) the request is still created and the e-mails still go out.
  if (!(await isX25519Supported())) return request;

  const documentId = request.id ?? crypto.randomUUID();
  const team = await teamService.getTeam(request.teamId);
  const members = (team.members || []).filter(
    (member) => member.isActive && member.user,
  );
  const memberByEmail = new Map(
    members.map((member) => [member.user!.email.trim().toLowerCase(), member]),
  );
  const keys = await batchGetPublicKeys([
    ...new Set([creatorUserId, ...members.map((member) => member.userId)]),
  ]);
  const keyByUserId = new Map(keys.map((key) => [key.userId, key]));
  const creatorKey = keyByUserId.get(creatorUserId);

  const recipients = await Promise.all(
    request.recipients.map(async (recipient) => {
      const signingToken = crypto.randomUUID();
      const actions = buildSigningNotificationActions(
        signingToken,
        request.isE2EEncrypted ? notificationE2EKey : null,
      );
      const member = memberByEmail.get(recipient.email.trim().toLowerCase());
      const recipientKey = member ? keyByUserId.get(member.userId) : undefined;
      const encryptFor = async (
        key: typeof recipientKey,
        actionUrl: string,
        action: string,
      ) => {
        // ML-KEM is an explicit Team policy. Members without a registered PQ key
        // retain the existing X25519 E2E path instead of losing notifications.
        if (!key?.x25519) return undefined;
        return encryptNotificationMetadata(
          { actionUrl, action, fileName: "Document de signature" },
          key.x25519.publicKey,
          selectPqNotificationPublicKey(
            Boolean(team.pqNotificationEncryptionEnabled),
            key.pqKey?.publicKey,
          ),
        );
      };
      return {
        ...recipient,
        signingToken,
        teamInviteNotification: await encryptFor(
          recipientKey,
          actions.invitation,
          "SIGN",
        ),
        teamProgressNotification: await encryptFor(
          creatorKey,
          `/signing/${documentId}`,
          "TRACK",
        ),
        teamCompletionNotification: await encryptFor(
          recipientKey,
          actions.completion,
          "DOWNLOAD",
        ),
      };
    }),
  );
  return { ...request, id: documentId, recipients };
};

const getMyDocuments = async (): Promise<SignatureRequest[]> => {
  return (await api.get("signing/documents")).data;
};

const getReceivedDocuments = async (): Promise<SignatureRequest[]> => {
  return (await api.get("signing/received")).data;
};

function assertSigningEncryption(document: {
  id: string;
  fileId?: string | null;
  isE2EEncrypted?: boolean;
}): void {
  const fragmentRequiresKey =
    typeof window !== "undefined" && /[#&]key=/.test(window.location.hash);
  if (
    !document.isE2EEncrypted &&
    (fragmentRequiresKey ||
      isContentV2FileId(document.id) ||
      !!(document.fileId && isContentV2FileId(document.fileId)))
  ) {
    throw new ContentIntegrityError(
      "This signing document requires end-to-end encryption",
    );
  }
}

const getDocument = async (id: string): Promise<SignatureRequest> => {
  const document = (await api.get(`signing/documents/${apiPathSegment(id)}`))
    .data;
  if (document.id !== id)
    throw new ContentIntegrityError("Signing document identity mismatch");
  assertSigningEncryption(document);
  return document;
};

const cancelDocument = async (id: string): Promise<void> => {
  await api.delete(`signing/documents/${apiPathSegment(id)}`);
};

const sendReminder = async (id: string): Promise<void> => {
  await api.post(`signing/documents/${apiPathSegment(id)}/remind`);
};

const downloadSigned = async (id: string): Promise<Blob> => {
  const response = await api.get(
    `signing/documents/${apiPathSegment(id)}/download`,
    {
      responseType: "blob",
    },
  );
  return response.data;
};

const downloadEvidence = async (id: string): Promise<Blob> => {
  const response = await api.get(
    `signing/documents/${apiPathSegment(id)}/evidence`,
    { responseType: "blob" },
  );
  return response.data;
};

/** Which recipients can sign at the reinforced level. */
const checkReinforcedEligibility = async (
  emails: string[],
): Promise<{ recipients: { email: string; eligible: boolean }[] }> => {
  return (
    await api.post("signing/recipients/reinforced-eligibility", { emails })
  ).data;
};

/** The caller's own forensic records (right of access). */
const downloadOwnForensicRecord = async (id: string): Promise<Blob> => {
  const response = await api.get(
    `signing/documents/${apiPathSegment(id)}/forensic/me`,
    { responseType: "blob" },
  );
  return response.data;
};

const getAuditTrail = async (id: string): Promise<SignatureAuditEvent[]> => {
  return (await api.get(`signing/documents/${apiPathSegment(id)}/audit`)).data;
};

const getSignaturesForFinalization = async (
  id: string,
): Promise<SigningFinalizationData> => {
  return (await api.get(`signing/documents/${apiPathSegment(id)}/signatures`))
    .data;
};

const decodeBase64 = (value: string): Uint8Array => {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
};

/** Request only the server-generated audit certificate page. */
const getE2ECertificatePage = async (
  id: string,
  documentHash: string,
): Promise<Uint8Array> => {
  const res = (
    await api.post(
      `signing/documents/${apiPathSegment(id)}/e2e-certificate-page`,
      {
        documentHash,
      },
    )
  ).data;
  return decodeBase64(res.certificatePage);
};

/** Send only the PDF ByteRange SHA-256 digest and receive its detached CMS. */
const signE2EDigest = async (
  id: string,
  digest: string,
  sourceDocumentHash: string,
): Promise<Uint8Array> => {
  const res = (
    await api.post(`signing/documents/${apiPathSegment(id)}/sign-e2e-digest`, {
      digest,
      sourceDocumentHash,
    })
  ).data;
  return decodeBase64(res.cms);
};

/**
 * E2E Step 2: Send re-encrypted signed PDF for storage.
 * Backend stores it and marks the document COMPLETED.
 */
const finalizeE2E = async (
  id: string,
  encryptedPdfBuffer: ArrayBuffer,
  finalDocumentHash: string,
  sourceDocumentHash: string,
): Promise<unknown> => {
  const bytes = new Uint8Array(encryptedPdfBuffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);

  return (
    await api.post(`signing/documents/${apiPathSegment(id)}/finalize-e2e`, {
      encryptedPdf: base64,
      finalDocumentHash,
      sourceDocumentHash,
    })
  ).data;
};

// ============================================================
// Public (recipient token) endpoints
// ============================================================

const getSigningPage = async (token: string): Promise<SigningPageData> => {
  const page = (await api.get(`signing/sign/${apiPathSegment(token)}`)).data;
  assertSigningEncryption(page.document);
  return page;
};

const sendSigningEmailOtp = async (token: string) =>
  (await api.post(`signing/sign/${apiPathSegment(token)}/email-otp/send`))
    .data as {
    verified: boolean;
    sent: boolean;
    expiresInSeconds?: number;
  };

const verifySigningEmailOtp = async (token: string, code: string) =>
  (
    await api.post(`signing/sign/${apiPathSegment(token)}/email-otp/verify`, {
      code,
    })
  ).data as { verified: boolean };

type PasskeyActionPayload =
  | {
      action: "SIGN";
      signatureData: string;
      signatureType: string;
      fieldValues?: { fieldId: string; value: string }[];
      displayedDocumentHash?: string;
    }
  | { action: "REJECT"; reason?: string };

const storeRecipientE2EKey = async (token: string, wrappedKey: string) => {
  await api.post(`signing/sign/${apiPathSegment(token)}/e2e-key`, {
    wrappedKey,
  });
};

const beginPasskeyRegistration = async (token: string) =>
  (
    await api.post(
      `signing/sign/${apiPathSegment(token)}/passkey/register/options`,
    )
  ).data as { challengeId: string; options: Record<string, unknown> };

const finishPasskeyRegistration = async (
  token: string,
  challengeId: string,
  response: Record<string, unknown>,
) =>
  (
    await api.post(
      `signing/sign/${apiPathSegment(token)}/passkey/register/verify`,
      { challengeId, response },
    )
  ).data as { verified: boolean };

const sendPasskeyEnrollmentCode = async (recipientId: string) =>
  (
    await api.post(
      `signing/passkey-enrollment/${apiPathSegment(recipientId)}/code`,
    )
  ).data as { sent: boolean; expiresInSeconds: number };

const confirmPasskeyEnrollment = async (recipientId: string, code: string) =>
  (
    await api.post(
      `signing/passkey-enrollment/${apiPathSegment(recipientId)}/confirm`,
      { code },
    )
  ).data as { expiresAt: string; confirmation?: string };

const beginPasskeyAction = async (
  token: string,
  payload: PasskeyActionPayload,
) =>
  (
    await api.post(
      `signing/sign/${apiPathSegment(token)}/passkey/options`,
      payload,
    )
  ).data as {
    challengeId: string;
    intentHash: string;
    documentHash: string;
    options: Record<string, unknown>;
  };

const signDocument = async (
  token: string,
  data: {
    signatureData: string;
    signatureType: string;
    fieldValues?: { fieldId: string; value: string }[];
    displayedDocumentHash?: string;
    passkeyChallengeId?: string;
    passkeyResponse?: Record<string, unknown>;
  },
): Promise<void> => {
  await api.post(`signing/sign/${apiPathSegment(token)}/sign`, data);
};

const rejectDocument = async (
  token: string,
  data: {
    reason?: string;
    passkeyChallengeId?: string;
    passkeyResponse?: Record<string, unknown>;
  },
): Promise<void> => {
  await api.post(`signing/sign/${apiPathSegment(token)}/reject`, data);
};

/**
 * Returns the URL to embed as an iframe for PDF preview (no auth needed).
 */
const getPreviewUrl = (token: string): string => {
  const base = api.defaults.baseURL || "/api";
  return `${base}/signing/sign/${apiPathSegment(token)}/preview`;
};

const getAuthenticatedPreviewUrl = (token: string): string => {
  const base = api.defaults.baseURL || "/api";
  return `${base}/signing/sign/${apiPathSegment(token)}/preview-authenticated`;
};

/**
 * Download the signed PDF using the signer's public token.
 */
const downloadSignedByToken = async (token: string): Promise<Blob> => {
  const response = await api.get(
    `signing/sign/${apiPathSegment(token)}/download-signed`,
    {
      responseType: "blob",
    },
  );
  return response.data;
};

const downloadSignedByTokenAuthenticated = async (
  token: string,
): Promise<Blob> => {
  const response = await api.get(
    `signing/sign/${apiPathSegment(token)}/download-signed-authenticated`,
    { responseType: "blob" },
  );
  return response.data;
};

/**
 * Download the original (encrypted) PDF for E2E finalization.
 */
const downloadOriginal = async (documentId: string): Promise<ArrayBuffer> => {
  const response = await api.get(
    `signing/documents/${apiPathSegment(documentId)}/original`,
    {
      responseType: "arraybuffer",
    },
  );
  return response.data;
};

export interface PaginatedTeamSignatures {
  documents: (SignatureRequest & { fileDeleted?: boolean })[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const getTeamDocuments = async (
  teamId: string,
  options: { page?: number; limit?: number } = {},
): Promise<PaginatedTeamSignatures> => {
  const params = new URLSearchParams();
  if (options.page) params.set("page", String(options.page));
  if (options.limit) params.set("limit", String(options.limit));
  const query = params.toString();
  const response = await api.get(
    `signing/team/${apiPathSegment(teamId)}${query ? `?${query}` : ""}`,
  );
  return response.data;
};

/**
 * Retry server-side finalization for a non-E2E document stuck in AWAITING_FINALIZATION.
 */
const retryFinalize = async (
  documentId: string,
): Promise<{ status: string }> => {
  const response = await api.post(
    `signing/documents/${apiPathSegment(documentId)}/retry-finalize`,
  );
  return response.data;
};

export type SigningPasskey = {
  id: string;
  createdAt: string;
  lastUsedAt: string | null;
  deviceType: string;
  backedUp: boolean;
  transports: string[];
};

const listSigningPasskeys = async (): Promise<SigningPasskey[]> =>
  (await api.get("signing/passkeys")).data;

const deleteSigningPasskey = async (id: string) => {
  await api.delete(`signing/passkeys/${apiPathSegment(id)}`);
};

const adminListSigningPasskeys = async (
  userId: string,
): Promise<SigningPasskey[]> =>
  (await api.get(`signing/admin/users/${apiPathSegment(userId)}/passkeys`))
    .data;

const adminResetSigningPasskeys = async (userId: string) => {
  await api.delete(`signing/admin/users/${apiPathSegment(userId)}/passkeys`);
};

const signingService = {
  createRequest,
  ensureRecipientKeyEnvelopes,
  getMyDocuments,
  getReceivedDocuments,
  getTeamDocuments,
  getDocument,
  cancelDocument,
  sendReminder,
  downloadSigned,
  downloadEvidence,
  downloadOwnForensicRecord,
  checkReinforcedEligibility,
  downloadOriginal,
  getAuditTrail,
  getSignaturesForFinalization,
  getE2ECertificatePage,
  signE2EDigest,
  finalizeE2E,
  retryFinalize,
  getSigningPage,
  sendSigningEmailOtp,
  verifySigningEmailOtp,
  storeRecipientE2EKey,
  beginPasskeyRegistration,
  finishPasskeyRegistration,
  sendPasskeyEnrollmentCode,
  confirmPasskeyEnrollment,
  beginPasskeyAction,
  signDocument,
  rejectDocument,
  getPreviewUrl,
  getAuthenticatedPreviewUrl,
  downloadSignedByToken,
  downloadSignedByTokenAuthenticated,
  listSigningPasskeys,
  deleteSigningPasskey,
  adminListSigningPasskeys,
  adminResetSigningPasskeys,
};

export default signingService;
