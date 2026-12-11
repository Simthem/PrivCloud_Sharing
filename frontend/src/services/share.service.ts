import {
  isContentV2ShareId,
  isContentV2FileId,
} from "../utils/shareContentContext.util";
import { ContentIntegrityError } from "../utils/contentV2.util";
import { createPreviewByteSource } from "../utils/previewRange.util";
import { PendingUpload } from "../types/share.type";
import { finalizeUpload } from "../utils/uploadCompletion.util";
import { deleteCookie, setCookie } from "cookies-next";
import { Zip, ZipPassThrough } from "fflate";
import mime from "mime-types";
import { FileMetaData, FileUploadResponse } from "../types/File.type";
import {
  decryptStream,
  downloadDecryptedBlob,
  importKeyFromBase64,
} from "../utils/crypto.util";
import { completeSafeLineChallenge, refreshTokenOnce } from "./api.service";
import { notifySafeLineChallenge } from "../utils/safeline-notify.util";
import { translateOutsideContext } from "../hooks/useTranslate.hook";
import {
  getSafeZipEntryName,
  uniqueZipEntryName,
} from "../utils/uploadPath.util";
import {
  doesFileSupportPreview,
  resolveFileMimeType,
} from "../utils/filePreview.util";
import {
  createDownloadProgressReporter,
  DOWNLOAD_DISK_BATCH_SIZE,
  MAX_IN_MEMORY_DOWNLOAD_SIZE,
  writeDownloadChunksToDisk,
} from "../utils/downloadStream.util";
import {
  openServiceWorkerDownload,
  SERVICE_WORKER_PIECE_BYTES,
} from "../utils/serviceWorkerDownload.util";
import { createResumableDownloadBody as createResumableResponseBody } from "../utils/downloadResume.util";
import {
  createParallelDirectDownloadBody,
  createRefreshingDirectRangeFetcher,
  DEFAULT_DIRECT_DOWNLOAD_CONCURRENCY,
  DEFAULT_DIRECT_DOWNLOAD_MAX_BUFFER_BYTES,
  DEFAULT_DIRECT_DOWNLOAD_PART_BYTES,
  resolveDirectDownloadParallelConfig,
} from "../utils/downloadParallel.util";
import { apiPathSegment } from "../utils/apiPath.util";

import {
  AdminShare,
  CreateReverseShare,
  CreateShare,
  MyReverseShare,
  MyShare,
  ReverseShare,
  Share,
  ShareKeyMaterial,
  ShareMetaData,
} from "../types/share.type";
import api from "./api.service";
import { trackDownload } from "./upload-state.service";
import type { ThrownError } from "../types/thrownError.type";

const list = async (): Promise<AdminShare[]> => {
  return (await api.get(`shares/all`)).data;
};

const removeFromAdminInventory = async (reference: string) => {
  await api.delete(`shares/admin/${apiPathSegment(reference)}`);
};

const create = async (share: CreateShare, isReverseShare = false) => {
  if (!isReverseShare) {
    deleteCookie("reverse_share_token");
  }
  return (await api.post("shares", { ...share, contentScheme: 2 })).data;
};

const completeShare = async (id: string, e2eKey?: string) => {
  const response = await finalizeUpload(
    async () =>
      (
        await api.post(
          `shares/${apiPathSegment(id)}/complete`,
          e2eKey ? { e2eKey } : {},
        )
      ).data,
    async () =>
      (
        await api.get(`shares/${apiPathSegment(id)}/from-owner`, {
          params: { _state: Date.now() },
        })
      ).data,
    id,
  );
  deleteCookie("reverse_share_token");
  return response;
};

const keepUploadAlive = async (id: string) => {
  await api.post(`shares/${apiPathSegment(id)}/upload-heartbeat`);
};

const createBridgeUploadToken = async (
  id: string,
  label?: string,
): Promise<{ token: string; expiresAt: string }> => {
  return (
    await api.post(`shares/${apiPathSegment(id)}/bridge-upload-token`, {
      label,
    })
  ).data;
};

const revertComplete = async (id: string) => {
  return (await api.delete(`shares/${apiPathSegment(id)}/complete`)).data;
};

function assertShareEncryption(share: Share, id: string): void {
  const fragmentRequiresKey =
    typeof window !== "undefined" &&
    /[#&]key=/.test(window.location.hash) &&
    (window.location.pathname.endsWith("/" + id) ||
      window.location.pathname.endsWith("/" + encodeURIComponent(id)));
  if (
    !share.isE2EEncrypted &&
    (fragmentRequiresKey ||
      isContentV2ShareId(id) ||
      share.files?.some((file: { id: string }) => isContentV2FileId(file.id)))
  ) {
    throw new ContentIntegrityError(
      "This share requires end-to-end encryption",
    );
  }
}

const get = async (id: string): Promise<Share> => {
  const share = (await api.get(`shares/${apiPathSegment(id)}`)).data;
  if (share?.id !== id)
    throw new ContentIntegrityError("Share identity mismatch");
  assertShareEncryption(share, id);
  return share;
};

const getFromOwner = async (id: string): Promise<Share> => {
  const share = (
    await api.get(`shares/${apiPathSegment(id)}/from-owner`, {
      params: { _state: Date.now() },
    })
  ).data;
  if (share?.id !== id)
    throw new ContentIntegrityError("Share identity mismatch");
  assertShareEncryption(share, id);
  return share;
};

const getMetaData = async (id: string): Promise<ShareMetaData> => {
  return (await api.get(`shares/${apiPathSegment(id)}/metaData`)).data;
};

const remove = async (id: string, discardUploadedFiles = false) => {
  await api.delete(`shares/${apiPathSegment(id)}`, {
    params: discardUploadedFiles ? { discardUploadedFiles: true } : undefined,
  });
};

const getPendingUploads = async (): Promise<PendingUpload[]> => {
  return (
    await api.get("shares/pending-uploads", { params: { _state: Date.now() } })
  ).data;
};

const getMyShares = async (): Promise<MyShare[]> => {
  return (await api.get("shares", { params: { _state: Date.now() } })).data;
};

const getStoredRecipients = async (): Promise<Array<string>> => {
  return (await api.get("shares/recipients")).data;
};

const getShareToken = async (
  id: string,
  password?: string,
  captchaToken?: string,
) => {
  await api.post(`/shares/${apiPathSegment(id)}/token`, {
    password,
    ...(captchaToken && { captchaToken }),
  });
};

const isShareIdAvailable = async (id: string): Promise<boolean> => {
  return (await api.get(`/shares/isShareIdAvailable/${apiPathSegment(id)}`))
    .data.isAvailable;
};

const downloadFile = async (shareId: string, fileId: string) => {
  const relayUrl = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}`;
  try {
    const authorization = (
      await api.get(
        `/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}/direct`,
      )
    ).data as { direct?: boolean; url?: string };
    const downloadUrl =
      authorization.direct && authorization.url ? authorization.url : relayUrl;
    window.location.assign(
      new URL(downloadUrl, window.location.origin).toString(),
    );
  } catch {
    window.location.assign(
      new URL(relayUrl, window.location.origin).toString(),
    );
  }
};

// Cache du chunkSize pour éviter des appels API répétés
let _cachedChunkSize: number | null = null;
const getChunkSize = async (): Promise<number> => {
  if (_cachedChunkSize !== null) return _cachedChunkSize;
  const configs = (await api.get("/configs")).data;
  const cfg = configs.find(
    (c: { key: string; value?: string; defaultValue?: string }) =>
      c.key === "share.chunkSize",
  );
  _cachedChunkSize = cfg
    ? parseInt(cfg.value ?? cfg.defaultValue ?? "10000000")
    : 10000000;
  return _cachedChunkSize;
};

const getEncryptionRecordConfig = (
  response: Response,
  legacyFallback: number,
): { size: number; exact: boolean } => {
  const advertised = Number(response.headers.get("X-Encryption-Chunk-Size"));
  const exact =
    Number.isSafeInteger(advertised) &&
    advertised >= 1_000_000 &&
    advertised <= 200_000_000;
  return { size: exact ? advertised : legacyFallback, exact };
};

/**
 * Native fetch wrapper with SafeLine 468 challenge retry loop.
 * Axios interceptors don't apply to native fetch, so we handle 468 here.
 *
 * Uses mode: "same-origin" so the browser sends Sec-Fetch-Mode: same-origin
 * instead of "cors" (the fetch() default).  SafeLine WAF treats same-origin
 * requests more permissively for large binary responses (file downloads).
 *
 * On 468:
 *  1. Try hidden iframe auto-solve (completeSafeLineChallenge).
 *  2. If that fails, fire cross-tab notification (OS popup + audio beep) so
 *     the user can manually solve the challenge.
 *  3. Retry with exponential backoff up to MAX_468_RETRIES.
 */
const MAX_468_RETRIES = 5;
const DOWNLOAD_468_BACKOFF_BASE = 5_000; // 5 s

const fetchSameOriginStreaming = async (
  url: string,
  signal?: AbortSignal,
  extraHeaders: Record<string, string> = {},
): Promise<Response> => {
  const opts: RequestInit = {
    credentials: "include",
    mode: "same-origin",
    cache: "no-store",
    headers: {
      Accept: "application/octet-stream",
      "X-Download-Stream": "1",
      ...extraHeaders,
    },
    ...(signal && { signal }),
  };

  let tokenRefreshAttempted = false;
  let transientAttempts = 0;

  for (let attempt = 0; attempt <= MAX_468_RETRIES; attempt++) {
    const response = await fetch(url, opts);
    const responseType = response.headers.get("Content-Type") || "";
    const wafLike403 =
      response.status === 403 &&
      !responseType.toLowerCase().includes("application/json");

    if (response.status === 401 && !tokenRefreshAttempted) {
      tokenRefreshAttempted = true;
      await response.body?.cancel().catch(() => undefined);
      const refreshed = await refreshTokenOnce();
      if (refreshed.ok) {
        attempt--;
        continue;
      }
    }

    if (
      [429, 502, 503, 504].includes(response.status) &&
      transientAttempts < 5
    ) {
      transientAttempts++;
      await response.body?.cancel().catch(() => undefined);
      const retryAfterSeconds = Number(response.headers.get("Retry-After"));
      const delay =
        Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? Math.min(retryAfterSeconds * 1_000, 30_000)
          : Math.min(500 * Math.pow(2, transientAttempts - 1), 8_000);
      await new Promise((resolve) => setTimeout(resolve, delay));
      attempt--;
      continue;
    }

    if (response.status !== 468 && !wafLike403) {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response;
    }

    // SafeLine uses 468 for its explicit challenge and can emit an HTML 403
    // when a session cookie expires. A JSON 403 remains an application access
    // decision and is never treated as a WAF challenge.
    await response.body?.cancel().catch(() => undefined);

    try {
      await completeSafeLineChallenge();
      continue;
    } catch {
      /* The user is alerted below. */
    }

    notifySafeLineChallenge();
    const delay = DOWNLOAD_468_BACKOFF_BASE * Math.pow(2, attempt);
    await new Promise((r) => setTimeout(r, delay));
  }

  const t = translateOutsideContext();
  throw new Error(t("safeline.download.failed", { retries: MAX_468_RETRIES }));
};

type DirectDownloadAuthorization = {
  direct: true;
  url: string;
  candidates?: Array<{
    url: string;
    origin: string;
    addressingMode: "path" | "virtual-host";
  }>;
  expiresInSeconds: number;
  size: number;
  encryptionChunkSize: number | null;
  contentType?: string;
  directDownloadConcurrency?: number;
  directDownloadPartBytes?: number;
  directDownloadThresholdBytes?: number;
  directDownloadMaxBufferBytes?: number;
};

type DirectDownloadSession = DirectDownloadAuthorization & {
  expiresAt: number;
};

const directDownloadSessions = new Map<string, DirectDownloadSession>();
const MAX_CACHED_DIRECT_DOWNLOAD_SESSIONS = 128;

const cacheDirectDownloadSession = (
  downloadUrl: string,
  authorization: DirectDownloadSession,
) => {
  const now = Date.now();
  for (const [cachedUrl, cached] of directDownloadSessions) {
    if (cached.expiresAt <= now) directDownloadSessions.delete(cachedUrl);
  }
  while (
    !directDownloadSessions.has(downloadUrl) &&
    directDownloadSessions.size >= MAX_CACHED_DIRECT_DOWNLOAD_SESSIONS
  ) {
    const oldest = directDownloadSessions.keys().next().value;
    if (typeof oldest !== "string") break;
    directDownloadSessions.delete(oldest);
  }
  directDownloadSessions.delete(downloadUrl);
  directDownloadSessions.set(downloadUrl, authorization);
};

const getDirectDownloadAuthorizationUrl = (
  downloadUrl: string,
): string | null => {
  if (typeof window === "undefined") return null;
  const parsed = new URL(downloadUrl, window.location.origin);
  if (
    parsed.origin !== window.location.origin ||
    !/^\/api\/shares\/[^/]+\/files\/[^/]+$/.test(parsed.pathname)
  ) {
    return null;
  }
  parsed.pathname += "/direct";
  return parsed.pathname + parsed.search;
};

const requestDirectDownloadAuthorization = async (
  downloadUrl: string,
  authorizationUrl: string,
  signal?: AbortSignal,
): Promise<DirectDownloadSession | null> => {
  const controlResponse = await fetchSameOriginStreaming(
    authorizationUrl,
    signal,
    { Accept: "application/json" },
  );
  const data = (await controlResponse.json()) as
    | DirectDownloadAuthorization
    | { direct?: false };
  if (
    !data.direct ||
    typeof data.url !== "string" ||
    !Number.isSafeInteger(data.size) ||
    data.size < 0
  ) {
    return null;
  }

  const authorization: DirectDownloadSession = {
    ...data,
    expiresAt:
      Date.now() + Math.max(60, Number(data.expiresInSeconds) || 60) * 1_000,
  };
  cacheDirectDownloadSession(downloadUrl, authorization);
  return authorization;
};

const getBoundedDirectDownloadThreshold = (
  advertised: number | undefined,
  partBytes: number,
): number => {
  const minimum = partBytes * 2;
  const fallback = Math.max(64 * 1024 * 1024, minimum);
  if (!Number.isSafeInteger(advertised) || advertised! < 0) return fallback;
  return Math.max(minimum, Math.min(advertised!, 4 * 1024 * 1024 * 1024));
};

const canUseParallelDirectDownload = (
  downloadUrl: string,
  authorization: DirectDownloadSession,
  isResume: boolean,
) => {
  if (isResume || authorization.size <= 0) return null;
  const parsed = new URL(downloadUrl, window.location.origin);
  // Prefix/preview reads intentionally stay mono-range: launching several
  // large ranges would waste bandwidth when the caller only consumes a prefix.
  if (parsed.searchParams.get("download") === "false") return null;

  const encryptedRecordBytes =
    authorization.encryptionChunkSize &&
    Number.isSafeInteger(authorization.encryptionChunkSize) &&
    authorization.encryptionChunkSize > 0
      ? authorization.encryptionChunkSize + 28
      : null;
  const config = resolveDirectDownloadParallelConfig({
    totalSize: authorization.size,
    concurrency:
      authorization.directDownloadConcurrency ??
      DEFAULT_DIRECT_DOWNLOAD_CONCURRENCY,
    partBytes:
      authorization.directDownloadPartBytes ??
      DEFAULT_DIRECT_DOWNLOAD_PART_BYTES,
    maxBufferBytes:
      authorization.directDownloadMaxBufferBytes ??
      DEFAULT_DIRECT_DOWNLOAD_MAX_BUFFER_BYTES,
    encryptedRecordBytes,
  });
  const threshold = getBoundedDirectDownloadThreshold(
    authorization.directDownloadThresholdBytes,
    config.partBytes,
  );
  return config.enabled && authorization.size >= threshold
    ? { config, encryptedRecordBytes }
    : null;
};

const fetchDirectStreaming = async (
  url: string,
  signal?: AbortSignal,
  extraHeaders: Record<string, string> = {},
): Promise<Response | null> => {
  const authorizationUrl = getDirectDownloadAuthorizationUrl(url);
  if (!authorizationUrl) return null;
  const isResume = typeof extraHeaders.Range === "string";

  for (let attempt = 0; attempt < 2; attempt++) {
    let authorization: DirectDownloadSession | null | undefined =
      directDownloadSessions.get(url);
    if (
      !isResume ||
      !authorization ||
      authorization.expiresAt <= Date.now() + 30_000
    ) {
      try {
        authorization = await requestDirectDownloadAuthorization(
          url,
          authorizationUrl,
          signal,
        );
        if (!authorization) return null;
      } catch {
        return null;
      }
    }

    try {
      const parallel = canUseParallelDirectDownload(
        url,
        authorization,
        isResume,
      );
      if (parallel) {
        const fetchRange = createRefreshingDirectRangeFetcher({
          initialAuthorization: authorization,
          refreshAuthorization: async (stale, refreshSignal) => {
            const cached = directDownloadSessions.get(url);
            if (
              cached &&
              cached.url !== stale.url &&
              cached.expiresAt > Date.now() + 30_000
            ) {
              return cached;
            }
            directDownloadSessions.delete(url);
            const refreshed = await requestDirectDownloadAuthorization(
              url,
              authorizationUrl,
              refreshSignal,
            );
            if (!refreshed) {
              throw new Error("Direct download authorization refresh failed");
            }
            return refreshed;
          },
        });
        const direct = createParallelDirectDownloadBody({
          totalSize: authorization.size,
          concurrency: parallel.config.concurrency,
          partBytes: parallel.config.partBytes,
          maxBufferBytes: parallel.config.maxBufferBytes,
          encryptedRecordBytes: parallel.encryptedRecordBytes,
          fetchRange,
          signal,
        });
        const headers = new Headers({
          "Accept-Ranges": "bytes",
          "Content-Length": String(authorization.size),
          "Content-Type":
            authorization.contentType || "application/octet-stream",
        });
        if (authorization.encryptionChunkSize) {
          headers.set(
            "X-Encryption-Chunk-Size",
            String(authorization.encryptionChunkSize),
          );
        }
        console.info(
          `[download] init -> transport=direct-s3-ranges lanes=${direct.config.concurrency} ` +
            `partMiB=${Math.round(direct.config.partBytes / 1024 / 1024)} ` +
            `bufferMiB=${Math.round(direct.config.maxBufferBytes / 1024 / 1024)} ` +
            `parts=${direct.config.totalParts} isE2E=${Boolean(authorization.encryptionChunkSize)}`,
        );
        return new Response(direct.stream, {
          status: 200,
          headers,
        });
      }

      const directHeaders: Record<string, string> = {
        Accept: "application/octet-stream",
      };
      if (extraHeaders.Range) directHeaders.Range = extraHeaders.Range;
      const response = await fetch(authorization.url, {
        credentials: "omit",
        mode: "cors",
        cache: "no-store",
        headers: directHeaders,
        ...(signal && { signal }),
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        if (response.status === 403 && attempt === 0) {
          directDownloadSessions.delete(url);
          continue;
        }
        return null;
      }
      if (isResume && response.status !== 206) {
        await response.body?.cancel().catch(() => undefined);
        return null;
      }

      // Preserve the metadata headers previously emitted by Nest. S3 owns
      // Content-Length/Content-Range; the encrypted-record layout remains
      // trusted metadata returned by the authenticated control plane.
      const headers = new Headers(response.headers);
      if (
        authorization.encryptionChunkSize &&
        !headers.has("X-Encryption-Chunk-Size")
      ) {
        headers.set(
          "X-Encryption-Chunk-Size",
          String(authorization.encryptionChunkSize),
        );
      }
      if (!isResume && !headers.has("Content-Length")) {
        headers.set("Content-Length", String(authorization.size));
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    } catch {
      directDownloadSessions.delete(url);
      return null;
    }
  }
  return null;
};

const fetchStreaming = async (
  url: string,
  signal?: AbortSignal,
  extraHeaders: Record<string, string> = {},
): Promise<Response> => {
  const directResponse = await fetchDirectStreaming(url, signal, extraHeaders);
  if (directResponse) return directResponse;
  return fetchSameOriginStreaming(url, signal, extraHeaders);
};

/**
 * Keep one logical byte stream alive across a dropped HTTP response.
 *
 * The next request starts at the exact number of bytes already enqueued into
 * the stream. This also works for E2E data: decryptStream keeps any partial
 * AES-GCM record in its own buffer while this source reconnects underneath it.
 */
const createResumableDownloadBody = (
  url: string,
  initialResponse: Response,
  signal?: AbortSignal,
): { stream: ReadableStream<Uint8Array>; totalSize: number } =>
  createResumableResponseBody(
    initialResponse,
    (offset) =>
      fetchStreaming(url, signal, {
        Range: `bytes=${offset}-`,
        "X-Download-Resume": "1",
      }),
    signal,
  );

type SaveTarget = {
  batchSize: number;
  setSize(_size: number | null): void;
  write(_data: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
  /** Also deletes the empty file left by the save picker. */
  abort(): Promise<void>;
};

/**
 * A browser download fed by the service worker, so it shows in the browser
 * downloads, or else a file chosen with the save picker. Null when neither is
 * available. Must run in the click handler, before any other await.
 */
const openSaveTarget = async (
  suggestedName: string,
): Promise<SaveTarget | "cancelled" | null> => {
  const sink = await openServiceWorkerDownload(suggestedName);
  if (sink) return { ...sink, batchSize: SERVICE_WORKER_PIECE_BYTES };
  if (typeof window === "undefined" || !("showSaveFilePicker" in window))
    return null;
  let fileHandle: FileSystemFileHandle | null = null;
  try {
    fileHandle = await window.showSaveFilePicker!({ suggestedName });
    const handle = fileHandle;
    const writable = await handle.createWritable();
    return {
      batchSize: DOWNLOAD_DISK_BATCH_SIZE,
      setSize: () => undefined,
      write: (data) => writable.write(data),
      close: () => writable.close(),
      abort: async () => {
        await writable.abort().catch(() => undefined);
        await handle.remove?.().catch(() => undefined);
      },
    };
  } catch (caughtValue) {
    if ((caughtValue as ThrownError).name === "AbortError") return "cancelled";
    // A picker can exist and still be unavailable (policy, iframe, bug).
    await fileHandle?.remove?.().catch(() => undefined);
    return null;
  }
};

/** Stops the download already opened when the work before the copy fails. */
const abortOnError = async <T>(
  target: SaveTarget | null,
  work: () => Promise<T>,
): Promise<T> => {
  try {
    return await work();
  } catch (error) {
    await target?.abort();
    throw error;
  }
};

/**
 * Télécharge un fichier chiffré E2E en streaming, le déchiffre chunk par
 * chunk côté client, puis écrit sur disque progressivement.
 *
 * - Service worker : téléchargement classique du navigateur, visible dans
 *   ses téléchargements, mémoire bornée aux records crypto + 1 MiB.
 * - Chrome/Edge sans service worker : File System Access API
 *   (showSaveFilePicker), mémoire bornée aux records crypto + 32 MiB.
 * - Firefox/Safari : accumulation des chunks déchiffrés en Blob parts
 *   uniquement pour les fichiers assez petits pour rester sûrs en mémoire.
 */
const downloadFileE2E = async (
  shareId: string,
  fileId: string,
  fileName: string,
  encodedKey: string,
  onProgress?: (_downloadedBytes: number, _totalBytes: number) => void,
  signal?: AbortSignal,
) => {
  const downloadUrl = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}`;
  const keyPromise = importKeyFromBase64(encodedKey);
  const chunkSizePromise = getChunkSize();
  const mimeType = (
    mime.contentType(fileName) || "application/octet-stream"
  ).split(";")[0];

  // Start crypto preparation, config lookup and network request together.
  // The save picker then hides most of this startup latency.
  const fetchPromise = fetchStreaming(downloadUrl, signal);

  const target = await openSaveTarget(fileName);
  if (target === "cancelled") {
    try {
      (await fetchPromise).body?.cancel();
    } catch {
      /* ignored */
    }
    return;
  }

  const [response, key, legacyChunkSize] = await abortOnError(target, () =>
    Promise.all([fetchPromise, keyPromise, chunkSizePromise]),
  );
  const resumable = createResumableDownloadBody(downloadUrl, response, signal);
  const totalSize = resumable.totalSize;
  const cryptoRecord = getEncryptionRecordConfig(response, legacyChunkSize);

  if (!target && totalSize > MAX_IN_MEMORY_DOWNLOAD_SIZE) {
    await resumable.stream.cancel();
    const error = new Error("Direct disk access is required for this download");
    error.name = "LargeDownloadRequiresDiskAccessError";
    throw error;
  }

  const progress = createDownloadProgressReporter(onProgress, totalSize);

  // Wrap stream with progress tracking when callback is provided.
  // TransformStream counts encrypted bytes as they flow to decryptStream.
  let body: ReadableStream<Uint8Array> = resumable.stream;
  if (onProgress) {
    let bytesRead = 0;
    body = resumable.stream.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          bytesRead += chunk.length;
          progress.update(bytesRead);
          controller.enqueue(chunk);
        },
      }),
    );
  }

  if (target) {
    // Batch the small crypto records into stable sequential disk writes.
    try {
      await writeDownloadChunksToDisk(
        decryptStream(
          body,
          key,
          cryptoRecord.size,
          totalSize,
          cryptoRecord.exact,
          undefined,
          { fileId, shareId },
        ),
        target,
        signal,
        target.batchSize,
      );
      await target.close();
      progress.complete(totalSize);
    } catch (e) {
      await target.abort();
      throw e;
    }
  } else {
    // Fallback: accumulate decrypted chunks into Blob parts.
    // Blob can be backed by disk internally, unlike ArrayBuffer.
    const parts: BlobPart[] = [];
    for await (const chunk of decryptStream(
      body,
      key,
      cryptoRecord.size,
      totalSize,
      cryptoRecord.exact,
      undefined,
      { fileId, shareId },
    )) {
      parts.push(new Uint8Array(chunk) as BlobPart);
    }
    const blob = new Blob(parts, { type: mimeType });
    downloadDecryptedBlob(blob, fileName);
    progress.complete(totalSize);
  }
};

/**
 * Récupère un fichier chiffré E2E sous forme d'ArrayBuffer déchiffré.
 * Utilisé pour les previews.  Streaming decrypt réduit le peak mémoire
 * en ne gardant jamais le buffer chiffré + déchiffré simultanément.
 */
const fetchDecryptedFile = async (
  shareId: string,
  fileId: string,
  encodedKey: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> => {
  const downloadUrl = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}?download=false`;
  const [key, legacyChunkSize, response] = await Promise.all([
    importKeyFromBase64(encodedKey),
    getChunkSize(),
    fetchStreaming(downloadUrl, signal),
  ]);
  const resumable = createResumableDownloadBody(downloadUrl, response, signal);
  const totalSize = resumable.totalSize;
  const cryptoRecord = getEncryptionRecordConfig(response, legacyChunkSize);

  const parts: Uint8Array[] = [];
  let totalDecrypted = 0;
  for await (const chunk of decryptStream(
    resumable.stream,
    key,
    cryptoRecord.size,
    totalSize,
    cryptoRecord.exact,
    undefined,
    { fileId, shareId },
  )) {
    parts.push(chunk);
    totalDecrypted += chunk.length;
  }

  // Combine into a single ArrayBuffer for the caller
  const result = new Uint8Array(totalDecrypted);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result.buffer;
};

/** Authenticated random access for previews; keys remain in the client. */
export const fetchFilePreviewSource = async (
  shareId: string,
  fileId: string,
  encodedKey?: string | null,
  signal?: AbortSignal,
) => {
  const url = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}?download=false`;
  const key = encodedKey ? await importKeyFromBase64(encodedKey) : undefined;
  let directAllowed = true;
  const fetchRange = async (
    start: number,
    end: number,
    readSignal?: AbortSignal,
  ) => {
    const headers = { Range: `bytes=${start}-${end}` };
    if (directAllowed) {
      const direct = await fetchDirectStreaming(
        url,
        readSignal || signal,
        headers,
      );
      if (
        direct &&
        direct.status === 206 &&
        direct.headers
          .get("Content-Range")
          ?.startsWith(`bytes ${start}-${end}/`)
      )
        return direct;
      await direct?.body?.cancel().catch(() => undefined);
      // Some S3 CORS configurations hide Content-Range. Keep the authenticated
      // API range transport usable instead of falling back to a full download.
      directAllowed = false;
    }
    return fetchSameOriginStreaming(url, readSignal || signal, headers);
  };
  return createPreviewByteSource(fetchRange, key, getChunkSize, signal, {
    fileId,
    shareId,
  });
};

const fetchDecryptedFilePrefix = async (
  shareId: string,
  fileId: string,
  encodedKey: string,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<ArrayBuffer> => {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes <= 0 ||
    maxBytes > 1024 * 1024
  ) {
    throw new Error("Invalid preview size limit");
  }
  const source = await fetchFilePreviewSource(
    shareId,
    fileId,
    encodedKey,
    signal,
  );
  return (await source.read(0, Math.min(maxBytes, source.size), signal)).buffer;
};

const removeFile = async (shareId: string, fileId: string) => {
  await api.delete(
    `shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}`,
  );
};

/**
 * Download a non-encrypted file with progress tracking and cancellation.
 * Uses fetch + ReadableStream when the browser can stream directly to disk.
 *
 * Service worker: a regular browser download, listed in its downloads.
 * Otherwise Chrome/Edge: File System Access API, batched disk writes.
 * Other browsers: native navigation download, so the browser owns buffering
 * and large files are never accumulated in the page's JavaScript heap.
 */
const downloadFileWithProgress = async (
  shareId: string,
  fileId: string,
  fileName: string,
  onProgress?: (_downloadedBytes: number, _totalBytes: number) => void,
  signal?: AbortSignal,
) => {
  const target = await openSaveTarget(fileName);
  if (target === "cancelled") return;
  if (!target) {
    // The browser downloads the file itself.
    await downloadFile(shareId, fileId);
    return;
  }

  const downloadUrl = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}`;
  const response = await abortOnError(target, () =>
    fetchStreaming(downloadUrl, signal),
  );
  const resumable = createResumableDownloadBody(downloadUrl, response, signal);
  const totalSize = resumable.totalSize;
  target.setSize(totalSize > 0 ? totalSize : null);
  const reader = resumable.stream.getReader();
  let downloaded = 0;
  const progress = createDownloadProgressReporter(onProgress, totalSize);

  try {
    async function* responseChunks(): AsyncGenerator<Uint8Array> {
      for (;;) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const { done, value } = await reader.read();
        if (done) return;
        downloaded += value.length;
        progress.update(downloaded);
        yield value;
      }
    }

    await writeDownloadChunksToDisk(
      responseChunks(),
      target,
      signal,
      target.batchSize,
    );
    await target.close();
    progress.complete(downloaded);
  } catch (caughtValue) {
    const e = caughtValue as ThrownError;
    await target.abort();
    try {
      reader.cancel();
    } catch {
      /* ignored */
    }
    throw e;
  }
};

/**
 * Téléchargement groupé E2E avec streaming :
 * - Déchiffre chaque fichier en streaming (1 chunk en mémoire à la fois)
 * - Construit le ZIP en streaming via fflate Zip/ZipPassThrough
 * - Chrome/Edge : écrit le ZIP directement sur disque (FSAA)
 * - Firefox/Safari : accumule les fragments ZIP en Blob parts
 *
 * Peak mémoire : ~taille du plus gros fichier (pendant son déchiffrement)
 * + sortie ZIP progressive.  Vs ancien code : ~somme de tous les fichiers x2.
 */
const downloadAllAsZipE2E = async (
  shareId: string,
  files: FileMetaData[],
  encodedKey: string,
  onProgress?: (_downloadedBytes: number, _totalBytes: number) => void,
  signal?: AbortSignal,
) => {
  // Démarre la préparation crypto + la première requête EN PARALLÈLE de
  // l'ouverture du file picker pour masquer la latence réseau initiale.
  const keyPromise = importKeyFromBase64(encodedKey);
  const chunkSizePromise = getChunkSize();
  const firstFetchPromise: Promise<Response | null> =
    files.length > 0
      ? fetchStreaming(
          `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(files[0].id)}`,
          signal,
        )
      : Promise.resolve(null);

  const target = await openSaveTarget(`${shareId}.zip`);
  if (target === "cancelled") {
    // Annulation utilisateur : libérer la requête en vol
    try {
      (await firstFetchPromise)?.body?.cancel();
    } catch {
      /* ignored */
    }
    return;
  }

  const [key, chunkSize] = await abortOnError(target, () =>
    Promise.all([keyPromise, chunkSizePromise]),
  );

  // Total octets pour jauge byte-level (taille ciphertext)
  const totalBytes = files.reduce(
    (s, f) => s + (f.size ? parseInt(f.size) : 0),
    0,
  );
  let downloadedBytes = 0;
  const progress = createDownloadProgressReporter(onProgress, totalBytes);

  // Chain of write promises for async zip.ondata -> target
  let writeChain = Promise.resolve();
  const blobParts: BlobPart[] = [];

  const zip = new Zip();
  zip.ondata = (_err, data, _final) => {
    // fflate may reuse internal buffers -- always copy
    const copy = new Uint8Array(data);
    if (target) {
      writeChain = writeChain.then(() => target.write(copy));
    } else {
      blobParts.push(copy);
    }
  };

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileUrl = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(file.id)}`;
      const response =
        i === 0
          ? (await firstFetchPromise)!
          : await fetchStreaming(fileUrl, signal);
      const resumable = createResumableDownloadBody(fileUrl, response, signal);
      const totalSize = resumable.totalSize;
      const cryptoRecord = getEncryptionRecordConfig(response, chunkSize);

      // Compte les octets chiffrés au passage pour la progression globale
      const body = onProgress
        ? resumable.stream.pipeThrough(
            new TransformStream<Uint8Array, Uint8Array>({
              transform(chunk, controller) {
                downloadedBytes += chunk.length;
                progress.update(downloadedBytes);
                controller.enqueue(chunk);
              },
            }),
          )
        : resumable.stream;

      // level 0 = store (no compression) -- data is encrypted, incompressible
      const entry = new ZipPassThrough(getSafeZipEntryName(file));
      zip.add(entry);

      for await (const chunk of decryptStream(
        body,
        key,
        cryptoRecord.size,
        totalSize,
        cryptoRecord.exact,
        undefined,
        { fileId: file.id, shareId },
      )) {
        entry.push(chunk, false);
      }
      entry.push(new Uint8Array(0), true);
    }

    zip.end();

    if (target) {
      await writeChain;
      await target.close();
    } else {
      const blob = new Blob(blobParts, { type: "application/zip" });
      downloadDecryptedBlob(blob, `${shareId}.zip`);
    }
    progress.complete(downloadedBytes);
  } catch (e) {
    if (target) await target.abort();
    throw e;
  }
};

/**
 * Zip of files taken from any number of shares. Each file is fetched from its
 * own share and decrypted with `encodedKey` only when it is end-to-end
 * encrypted.
 */
const downloadFilesAsZip = async (
  files: {
    id: string;
    shareId: string;
    name: string;
    size?: string;
    isE2EEncrypted?: boolean;
  }[],
  encodedKey: string | null,
  zipName: string,
  onProgress?: (_downloadedBytes: number, _totalBytes: number) => void,
  signal?: AbortSignal,
) => {
  if (files.some((file) => file.isE2EEncrypted) && !encodedKey) {
    throw new Error("Missing decryption key");
  }
  const target = await openSaveTarget(zipName);
  if (target === "cancelled") return;

  const [key, chunkSize] = await abortOnError(target, () =>
    Promise.all([
      encodedKey ? importKeyFromBase64(encodedKey) : null,
      getChunkSize(),
    ]),
  );
  const totalBytes = files.reduce(
    (sum, file) => sum + (file.size ? parseInt(file.size) : 0),
    0,
  );
  let downloadedBytes = 0;
  const progress = createDownloadProgressReporter(onProgress, totalBytes);

  let writeChain = Promise.resolve();
  const blobParts: BlobPart[] = [];
  const zip = new Zip();
  zip.ondata = (_err, data) => {
    const copy = new Uint8Array(data);
    if (target) {
      writeChain = writeChain.then(() => target.write(copy));
    } else {
      blobParts.push(copy);
    }
  };

  const usedNames = new Set<string>();
  try {
    for (const file of files) {
      const fileUrl = `/api/shares/${apiPathSegment(file.shareId)}/files/${apiPathSegment(file.id)}`;
      const response = await fetchStreaming(fileUrl, signal);
      const resumable = createResumableDownloadBody(fileUrl, response, signal);
      const body = resumable.stream.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            downloadedBytes += chunk.length;
            progress.update(downloadedBytes);
            controller.enqueue(chunk);
          },
        }),
      );

      const entry = new ZipPassThrough(
        uniqueZipEntryName(getSafeZipEntryName(file), usedNames),
      );
      zip.add(entry);

      if (file.isE2EEncrypted && key) {
        const cryptoRecord = getEncryptionRecordConfig(response, chunkSize);
        for await (const chunk of decryptStream(
          body,
          key,
          cryptoRecord.size,
          resumable.totalSize,
          cryptoRecord.exact,
          undefined,
          { fileId: file.id, shareId: file.shareId },
        )) {
          entry.push(chunk, false);
        }
      } else {
        const reader = body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          entry.push(value, false);
        }
      }
      entry.push(new Uint8Array(0), true);
    }

    zip.end();

    if (target) {
      await writeChain;
      await target.close();
    } else {
      downloadDecryptedBlob(
        new Blob(blobParts, { type: "application/zip" }),
        zipName,
      );
    }
    progress.complete(downloadedBytes);
  } catch (e) {
    if (target) await target.abort();
    throw e;
  }
};

const uploadFile = async (
  shareId: string,
  chunk: Blob | ArrayBuffer,
  file: {
    id?: string;
    name: string;
    uploadRelativePath?: string;
    relativePath?: string;
  },
  chunkIndex: number,
  totalChunks: number,
): Promise<FileUploadResponse> => {
  // Use native fetch instead of axios (XMLHttpRequest) to avoid the
  // Chromium file-descriptor leak that causes SIGILL after ~800-1000
  // XHR-based chunk uploads on Linux.
  //
  // IMPORTANT FOR MEMORY: this function is called 1 000-2 000 times
  // for large uploads.  V8 keeps the full async-function activation
  // record alive until the returned Promise settles AND the caller
  // drops the reference.  Every local variable (controller, params,
  // response, url string, etc.) is retained.  To minimise pressure
  // we:
  //   1. Build the URL synchronously and drop URLSearchParams early
  //   2. Abort the controller right after reading the response to
  //      detach fetch-internal listeners immediately
  //   3. Null-out locals that are no longer needed

  let url = `/api/shares/${apiPathSegment(shareId)}/files?`;
  url += `name=${encodeURIComponent(file.name)}`;
  url += `&chunkIndex=${chunkIndex}&totalChunks=${totalChunks}`;
  if (file.id) url += `&id=${encodeURIComponent(file.id)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 300_000); // 5 min

  let response: Response | undefined;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-File-Name": encodeURIComponent(file.name),
        ...((file.uploadRelativePath || file.relativePath) && {
          "X-File-Relative-Path": encodeURIComponent(
            file.uploadRelativePath || file.relativePath!,
          ),
        }),
      },
      body: chunk,
      credentials: "include",
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      const httpStatus = response.status;
      let data: ThrownError["data"];
      try {
        data = await response.json();
      } catch {
        // body may not be JSON -- explicitly release the stream so the
        // browser can free the network buffer immediately.
        response.body?.cancel();
      }
      // Detach signal from fetch internals
      controller.abort();
      response = undefined;
      const err: Error & ThrownError = new Error(
        `Upload chunk ${chunkIndex} failed`,
      );
      err.status = httpStatus;
      err.data = data;
      throw err;
    }

    const result = (await response.json()) as FileUploadResponse;

    // Immediately detach the abort signal from fetch internals.
    // Without this, Chromium keeps the AbortController + Signal +
    // internal listener alive until GC.
    controller.abort();
    response = undefined;

    return result;
  } catch (caughtValue) {
    const e = caughtValue as ThrownError;
    clearTimeout(timeout);
    try {
      controller.abort();
    } catch {
      /* already aborted */
    }
    response = undefined;

    // Re-attach HTTP status for non-ok responses (the error path
    // above already sets it; this handles network/abort errors).
    if (!e.status && e.name === "AbortError") {
      e.status = 0;
    }
    throw e;
  }
};

const createReverseShare = async (reverseShare: CreateReverseShare) => {
  return (await api.post("reverseShares", reverseShare)).data;
};

/**
 * Upload a re-encrypted chunk to replace an existing file.
 * Uses PUT /shares/:shareId/files/:fileId/reencrypt.
 */
const uploadReencryptChunk = async (
  shareId: string,
  fileId: string,
  chunk: ArrayBuffer,
  chunkIndex: number,
  totalChunks: number,
  rotationId?: string,
  encryptionChunkSize?: number,
  sessionId?: string,
  signal?: AbortSignal,
): Promise<void> => {
  let url = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}/reencrypt?`;
  url += `chunkIndex=${chunkIndex}&totalChunks=${totalChunks}`;
  if (rotationId) url += `&rotationId=${encodeURIComponent(rotationId)}`;
  if (encryptionChunkSize) {
    url += `&encryptionChunkSize=${encryptionChunkSize}`;
  }
  if (sessionId) url += `&sessionId=${encodeURIComponent(sessionId)}`;

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 900_000);
  const abortFromCaller = () => controller.abort(signal?.reason);
  if (signal?.aborted) abortFromCaller();
  else signal?.addEventListener("abort", abortFromCaller, { once: true });

  let response: Response | undefined;
  try {
    response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: chunk,
      credentials: "include",
      signal: controller.signal,
    });

    if (!response.ok) {
      const httpStatus = response.status;
      let data: ThrownError["data"];
      try {
        data = await response.json();
      } catch {
        await response.body?.cancel();
      }
      response = undefined;
      const err: Error & ThrownError = new Error(
        `Reencrypt chunk ${chunkIndex} failed`,
      );
      err.status = httpStatus;
      err.data = data;
      throw err;
    }

    // Fully consume the empty NestJS response. Aborting a successful fetch
    // here accumulates AbortEvent work in Chromium during very large rotations
    // and can reset a request whose final bytes are still being flushed.
    await response.arrayBuffer();
    response = undefined;
  } catch (caughtValue) {
    const e = caughtValue as ThrownError;
    if (timedOut && e?.name === "AbortError") {
      const timeoutError: Error & ThrownError = new Error(
        `Reencrypt chunk ${chunkIndex} timed out`,
      );
      timeoutError.status = 0;
      throw timeoutError;
    }
    throw e;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
    response = undefined;
  }
};

const getMyReverseShares = async (): Promise<MyReverseShare[]> => {
  return (await api.get("reverseShares")).data;
};

const getReverseShare = async (
  reverseShareToken: string,
): Promise<ReverseShare> => {
  const { data } = await api.get(
    `/reverseShares/${apiPathSegment(reverseShareToken)}`,
  );
  setCookie("reverse_share_token", reverseShareToken);
  return data;
};

const removeReverseShare = async (id: string) => {
  await api.delete(`/reverseShares/${apiPathSegment(id)}`);
};

const updateReverseShare = async (
  id: string,
  data: {
    shareExpiration?: string;
    maxShareDuration?: string;
    encryptedReverseShareKey?: string;
  },
) => {
  await api.patch(`/reverseShares/${apiPathSegment(id)}`, data);
};

/**
 * Fetch the encrypted reverse share key (K_rs wrapped by K_master)
 * for E2E reverse share decryption. Requires authenticated user = RS creator.
 *
 * NOTE: The share page now reads encryptedReverseShareKey directly from the
 * share data (GET /shares/:id). This function is kept for external API clients.
 * Errors are propagated -- callers must handle them.
 */
const getEncryptedE2eKey = async (shareId: string): Promise<string | null> => {
  const { data } = await api.get(`/shares/${apiPathSegment(shareId)}/e2e-key`);
  return data?.encryptedReverseShareKey ?? null;
};

/**
 * Owner-side key material of a share: the reverse-share key K_rs, or for a
 * SHARE_DEK_V1 share the wrapped K_share. Both are wrapped by K_master.
 */
const getShareKeyMaterial = async (
  shareId: string,
): Promise<ShareKeyMaterial> => {
  const { data } = await api.get(`/shares/${apiPathSegment(shareId)}/e2e-key`);
  return {
    encryptedReverseShareKey: data?.encryptedReverseShareKey ?? null,
    cryptoScheme: data?.cryptoScheme ?? null,
    wrappedShareKey: data?.wrappedShareKey ?? null,
    wrappedShareKeyAlgorithm: data?.wrappedShareKeyAlgorithm ?? null,
    wrappedShareKeyVersion: data?.wrappedShareKeyVersion ?? null,
  };
};

/** Store K_share rewrapped under a new K_master (compare-and-set). */
const updateWrappedShareKey = async (
  shareId: string,
  wrappedShareKey: string,
  expectedVersion: number,
): Promise<{ wrappedShareKeyVersion: number }> => {
  const { data } = await api.patch(
    `/shares/${apiPathSegment(shareId)}/wrapped-share-key`,
    { wrappedShareKey, expectedVersion },
  );
  return data;
};

/** Anonymous crypto outcome counter. Never carries ids or key material. */
const reportCryptoEvent = async (event: {
  event: string;
  scheme: "LEGACY_ACCOUNT_KEY" | "SHARE_DEK_V1";
  client: "web" | "unknown";
  clientVersion?: string;
}) => {
  await api.post("/shares/crypto-events", event);
};

/**
 * Télécharge le ZIP global préparé par le serveur (non-E2E) en streaming
 * avec progression en octets et annulation via AbortSignal.
 *
 * Sans service worker ni File System Access API, délègue le téléchargement au
 * navigateur pour ne jamais accumuler un ZIP énorme dans le heap JavaScript.
 */
const downloadAllAsZip = async (
  shareId: string,
  onProgress?: (_downloadedBytes: number, _totalBytes: number) => void,
  signal?: AbortSignal,
) => {
  const zipUrl = `/api/shares/${apiPathSegment(shareId)}/files/zip`;
  const target = await openSaveTarget(`${shareId}.zip`);
  if (target === "cancelled") return;
  if (!target) {
    // The browser downloads the archive itself.
    window.location.assign(new URL(zipUrl, window.location.origin).toString());
    return;
  }

  const response = await abortOnError(target, async () => {
    const zipResponse = await fetchStreaming(zipUrl, signal);
    if (!zipResponse.body) throw new Error("Response has no body");
    return zipResponse;
  });
  const totalSize = parseInt(response.headers.get("Content-Length") || "0");
  if (!response.headers.has("Content-Encoding"))
    target.setSize(totalSize > 0 ? totalSize : null);

  const reader = response.body!.getReader();
  let downloaded = 0;
  const progress = createDownloadProgressReporter(onProgress, totalSize);

  try {
    async function* responseChunks(): AsyncGenerator<Uint8Array> {
      for (;;) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const { done, value } = await reader.read();
        if (done) return;
        downloaded += value.length;
        progress.update(downloaded);
        yield value;
      }
    }

    await writeDownloadChunksToDisk(
      responseChunks(),
      target,
      signal,
      target.batchSize,
    );
    await target.close();
    progress.complete(downloaded);
  } catch (caughtValue) {
    const e = caughtValue as ThrownError;
    await target.abort();
    try {
      reader.cancel();
    } catch {
      /* ignored */
    }
    throw e;
  }
};

/**
 * Download a selection of files as a client-side ZIP (non-E2E).
 * Fetches each file via streaming, pipes through fflate, writes to disk
 * (FSAA) or downloads as Blob.
 */
const downloadSelectedAsZip = async (
  shareId: string,
  files: FileMetaData[],
  onProgress?: (_downloadedBytes: number, _totalBytes: number) => void,
  signal?: AbortSignal,
) => {
  // Première requête en parallèle du file picker
  const firstFetchPromise: Promise<Response | null> =
    files.length > 0
      ? fetchStreaming(
          `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(files[0].id)}`,
          signal,
        )
      : Promise.resolve(null);

  const target = await openSaveTarget(`${shareId}-selection.zip`);
  if (target === "cancelled") {
    try {
      (await firstFetchPromise)?.body?.cancel();
    } catch {
      /* ignored */
    }
    return;
  }

  const totalBytes = files.reduce(
    (s, f) => s + (f.size ? parseInt(f.size) : 0),
    0,
  );
  let downloadedBytes = 0;
  const progress = createDownloadProgressReporter(onProgress, totalBytes);

  let writeChain = Promise.resolve();
  const blobParts: BlobPart[] = [];

  const zip = new Zip();
  zip.ondata = (_err, data, _final) => {
    const copy = new Uint8Array(data);
    if (target) {
      writeChain = writeChain.then(() => target.write(copy));
    } else {
      blobParts.push(copy);
    }
  };

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileUrl = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(file.id)}`;
      const response =
        i === 0
          ? (await firstFetchPromise)!
          : await fetchStreaming(fileUrl, signal);
      const resumable = createResumableDownloadBody(fileUrl, response, signal);

      const reader = resumable.stream.getReader();
      const entry = new ZipPassThrough(getSafeZipEntryName(file));
      zip.add(entry);

      let done = false;
      while (!done) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const result = await reader.read();
        done = result.done;
        if (result.value) {
          downloadedBytes += result.value.length;
          progress.update(downloadedBytes);
          entry.push(result.value, false);
        }
      }
      entry.push(new Uint8Array(0), true);
    }

    zip.end();

    if (target) {
      await writeChain;
      await target.close();
    } else {
      const blob = new Blob(blobParts, { type: "application/zip" });
      downloadDecryptedBlob(blob, `${shareId}-selection.zip`);
    }
    progress.complete(downloadedBytes);
  } catch (caughtValue) {
    const e = caughtValue as ThrownError;
    if (target) await target.abort();
    throw e;
  }
};

/**
 * Download a selection of E2E-encrypted files as a client-side ZIP.
 */
const downloadSelectedAsZipE2E = async (
  shareId: string,
  files: FileMetaData[],
  encodedKey: string,
  onProgress?: (_downloadedBytes: number, _totalBytes: number) => void,
  signal?: AbortSignal,
) => {
  const keyPromise = importKeyFromBase64(encodedKey);
  const chunkSizePromise = getChunkSize();
  const firstFetchPromise: Promise<Response | null> =
    files.length > 0
      ? fetchStreaming(
          `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(files[0].id)}`,
          signal,
        )
      : Promise.resolve(null);

  const target = await openSaveTarget(`${shareId}-selection.zip`);
  if (target === "cancelled") {
    try {
      (await firstFetchPromise)?.body?.cancel();
    } catch {
      /* ignored */
    }
    return;
  }

  const [key, chunkSize] = await abortOnError(target, () =>
    Promise.all([keyPromise, chunkSizePromise]),
  );

  const totalBytes = files.reduce(
    (s, f) => s + (f.size ? parseInt(f.size) : 0),
    0,
  );
  let downloadedBytes = 0;
  const progress = createDownloadProgressReporter(onProgress, totalBytes);

  let writeChain = Promise.resolve();
  const blobParts: BlobPart[] = [];

  const zip = new Zip();
  zip.ondata = (_err, data, _final) => {
    const copy = new Uint8Array(data);
    if (target) {
      writeChain = writeChain.then(() => target.write(copy));
    } else {
      blobParts.push(copy);
    }
  };

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileUrl = `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(file.id)}`;
      const response =
        i === 0
          ? (await firstFetchPromise)!
          : await fetchStreaming(fileUrl, signal);
      const resumable = createResumableDownloadBody(fileUrl, response, signal);
      const totalSize = resumable.totalSize;
      const cryptoRecord = getEncryptionRecordConfig(response, chunkSize);

      const body = onProgress
        ? resumable.stream.pipeThrough(
            new TransformStream<Uint8Array, Uint8Array>({
              transform(chunk, controller) {
                downloadedBytes += chunk.length;
                progress.update(downloadedBytes);
                controller.enqueue(chunk);
              },
            }),
          )
        : resumable.stream;

      const entry = new ZipPassThrough(getSafeZipEntryName(file));
      zip.add(entry);

      for await (const chunk of decryptStream(
        body,
        key,
        cryptoRecord.size,
        totalSize,
        cryptoRecord.exact,
        undefined,
        { fileId: file.id, shareId },
      )) {
        entry.push(chunk, false);
      }
      entry.push(new Uint8Array(0), true);
    }

    zip.end();

    if (target) {
      await writeChain;
      await target.close();
    } else {
      const blob = new Blob(blobParts, { type: "application/zip" });
      downloadDecryptedBlob(blob, `${shareId}-selection.zip`);
    }
    progress.complete(downloadedBytes);
  } catch (e) {
    if (target) await target.abort();
    throw e;
  }
};

const tracked =
  <A extends unknown[], R>(run: (..._args: A) => Promise<R>) =>
  (...args: A) =>
    trackDownload(() => run(...args));

export default {
  getPendingUploads,
  list,
  removeFromAdminInventory,
  create,
  completeShare,
  keepUploadAlive,
  createBridgeUploadToken,
  revertComplete,
  getShareToken,
  get,
  getFromOwner,
  remove,
  getMetaData,
  doesFileSupportPreview,
  getMyShares,
  isShareIdAvailable,
  downloadFile,
  downloadFileE2E: tracked(downloadFileE2E),
  downloadFileWithProgress: tracked(downloadFileWithProgress),
  downloadAllAsZip: tracked(downloadAllAsZip),
  downloadAllAsZipE2E: tracked(downloadAllAsZipE2E),
  downloadFilesAsZip: tracked(downloadFilesAsZip),
  downloadSelectedAsZip: tracked(downloadSelectedAsZip),
  downloadSelectedAsZipE2E: tracked(downloadSelectedAsZipE2E),
  fetchDecryptedFile,
  fetchDecryptedFilePrefix,
  removeFile,
  uploadFile,
  uploadReencryptChunk,
  getReverseShare,
  createReverseShare,
  getMyReverseShares,
  removeReverseShare,
  updateReverseShare,
  getEncryptedE2eKey,
  getShareKeyMaterial,
  updateWrappedShareKey,
  reportCryptoEvent,
  getStoredRecipients,
};

/** Plain file bytes, for previews the browser cannot render from the URL. */
const fetchFileBuffer = async (
  shareId: string,
  fileId: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> => {
  const response = await fetchStreaming(
    `/api/shares/${apiPathSegment(shareId)}/files/${apiPathSegment(fileId)}?download=false`,
    signal,
  );
  return response.arrayBuffer();
};

export {
  resolveFileMimeType,
  fetchDecryptedFile,
  fetchFileBuffer,
  fetchDecryptedFilePrefix,
  downloadFileE2E,
  downloadAllAsZipE2E,
  downloadSelectedAsZip,
  downloadSelectedAsZipE2E,
};
