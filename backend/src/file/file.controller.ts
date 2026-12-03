import { activeTeamRotationStatuses } from "src/team/teamRotationSafety.util";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Headers,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import { hours, minutes, Throttle } from "@nestjs/throttler";
import contentDisposition from "content-disposition";
import { Request, Response } from "express";
import type { Readable } from "node:stream";
import { Share, User } from "@prisma/client";
import { BridgeUploadTokenService } from "src/bridgeUpload/bridge-upload-token.service";
import { CreateShareGuard } from "src/share/guard/createShare.guard";
import { ShareOwnerGuard } from "src/share/guard/shareOwner.guard";
import { DownloadNotificationService } from "src/downloadNotification/downloadNotification.service";
import { PrismaService } from "src/prisma/prisma.service";
import { SHARE_DEK_V1 } from "src/share/share-crypto-scheme";
import { FILE_META_V1, isValidEncryptedMetadata } from "./file-metadata-scheme";
import { TeamNotificationService } from "src/teamNotification/teamNotification.service";
import { FileService } from "./file.service";
import { FileSecurityGuard } from "./guard/fileSecurity.guard";
import * as mime from "mime-types";
import { serializeActivityNames } from "src/team/team-activity-names.util";
import { SafeIdPipe } from "src/share/pipe/safeId.pipe";
import {
  getMaxUploadPayloadBytes,
  getUploadChunkLimit,
  MAX_UPLOAD_CHUNK_BYTES,
} from "./upload-limit.util";
import {
  contentHeaderBytes,
  ContentScheme,
  parseContentScheme,
} from "./content-scheme.util";

const STREAMING_UPLOAD_CONTENT_TYPE = "application/vnd.privcloud.chunk";
const S3_MIN_MULTIPART_PART_BYTES = 5 * 1024 * 1024;
const MAX_MULTIPART_PART_AUTHORIZATIONS = 32;

type MultipartInitializationBody = {
  id?: unknown;
  name?: unknown;
  relativePath?: unknown;
  encryptedMetadata?: unknown;
  totalChunks?: unknown;
  fileSize?: unknown;
  chunkSize?: unknown;
  initialChunkSize?: unknown;
  encryptionChunkSize?: unknown;
  contentScheme?: unknown;
};

type MultipartPartAuthorizationBody = MultipartInitializationBody & {
  chunkIndex?: unknown;
  contentLength?: unknown;
};

type MultipartPartsAuthorizationBody = MultipartInitializationBody & {
  parts?: unknown;
};

export type FileByteRange = { start: number; end: number };

type ParsedMultipartInitialization = {
  id: string;
  name: string;
  relativePath?: string;
  encryptedMetadata?: string;
  totalChunks: number;
  fileSize: number;
  chunkSize: number;
  initialChunkSize: number;
  encryptionChunkSize?: number;
  contentScheme?: ContentScheme;
};

export function getMultipartPartPayloadLength(
  request: ParsedMultipartInitialization,
  chunkIndex: number,
): number {
  if (
    !Number.isSafeInteger(chunkIndex) ||
    chunkIndex < 0 ||
    chunkIndex >= request.totalChunks
  ) {
    throw new BadRequestException("Invalid multipart chunk index");
  }
  const start =
    chunkIndex === 0
      ? 0
      : request.initialChunkSize + (chunkIndex - 1) * request.chunkSize;
  const plainLength = Math.min(
    chunkIndex === 0 ? request.initialChunkSize : request.chunkSize,
    request.fileSize - start,
  );
  if (!Number.isSafeInteger(plainLength) || plainLength <= 0) {
    throw new BadRequestException("Invalid multipart chunk layout");
  }
  return getMaxUploadPayloadBytes(
    plainLength,
    plainLength,
    request.encryptionChunkSize,
    contentHeaderBytes(request.contentScheme, chunkIndex),
  );
}

/**
 * Streams a file and closes its source when the client leaves early. Nest
 * only pipes a StreamableFile: a request cancelled midway would leave the
 * source paused forever, holding its S3 connection and download slot, until
 * every slot is taken and each new download waits for a timeout.
 */
export function streamUntilClientLeaves(
  res: Pick<Response, "once">,
  stream: Readable,
): StreamableFile {
  res.once("close", () => {
    if (!stream.readableEnded && !stream.destroyed) stream.destroy();
  });
  return new StreamableFile(stream);
}

export function parseSingleByteRange(
  rangeHeader: string,
  fileSize: number,
): FileByteRange | undefined {
  if (!Number.isSafeInteger(fileSize) || fileSize <= 0) return undefined;

  // Deliberately support one range only. Multipart byte-range responses add
  // complexity and are unnecessary for the download and preview clients.
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
  if (!match || (!match[1] && !match[2])) return undefined;

  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return undefined;
    }
    return {
      start: Math.max(fileSize - suffixLength, 0),
      end: fileSize - 1,
    };
  }

  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : fileSize - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(requestedEnd) ||
    start < 0 ||
    start >= fileSize ||
    requestedEnd < start
  ) {
    return undefined;
  }

  return { start, end: Math.min(requestedEnd, fileSize - 1) };
}

const DIRECT_DOWNLOAD_RECORD_WINDOW_MS = 10 * 60 * 1000;

@Controller("shares/:shareId/files")
export class FileController {
  private readonly logger = new Logger(FileController.name);

  constructor(
    private fileService: FileService,
    private downloadNotificationService: DownloadNotificationService,
    private prisma: PrismaService,
    private teamNotificationService: TeamNotificationService,
    private bridgeUploadTokenService: BridgeUploadTokenService,
  ) {}

  @Post("multipart/init")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  @UseGuards(CreateShareGuard, ShareOwnerGuard)
  async initializeMultipartUpload(
    @Body() body: MultipartInitializationBody | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Req() req: Request,
  ) {
    const maxChunkBytes = getUploadChunkLimit(!!req.user);
    // A file that fits in one part goes to storage directly too: relayed
    // through the API, its bytes were inspected by the WAF, and a challenge
    // or a false positive on the content stalled the whole share.
    const request = this.parseMultipartInitialization(
      body,
      maxChunkBytes,
      true,
    );
    return this.fileService.initializeMultipartUpload(request, shareId);
  }

  @Post("multipart/part-url")
  @Throttle({ default: { limit: 20_000, ttl: hours(1) } })
  @UseGuards(CreateShareGuard, ShareOwnerGuard)
  async authorizeMultipartPartUpload(
    @Body() body: MultipartPartAuthorizationBody | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Req() req: Request,
  ) {
    const maxChunkBytes = getUploadChunkLimit(!!req.user);
    const request = this.parseMultipartInitialization(
      body,
      maxChunkBytes,
      true,
    );
    const chunkIndex = body?.chunkIndex;
    const contentLength = body?.contentLength;
    if (
      !Number.isSafeInteger(chunkIndex) ||
      !Number.isSafeInteger(contentLength)
    ) {
      throw new BadRequestException("Invalid multipart part authorization");
    }
    const expectedContentLength = getMultipartPartPayloadLength(
      request,
      chunkIndex as number,
    );
    if (contentLength !== expectedContentLength) {
      throw new BadRequestException(
        "Multipart part Content-Length does not match the declared layout",
      );
    }
    return this.fileService.authorizeMultipartPartUpload(
      request,
      shareId,
      chunkIndex as number,
      expectedContentLength,
    );
  }

  @Post("multipart/part-urls")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  @UseGuards(CreateShareGuard, ShareOwnerGuard)
  async authorizeMultipartPartsUpload(
    @Body() body: MultipartPartsAuthorizationBody | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Req() req: Request,
  ) {
    const maxChunkBytes = getUploadChunkLimit(!!req.user);
    return this.authorizeMultipartParts(body, shareId, maxChunkBytes, true);
  }

  private async authorizeMultipartParts(
    body: MultipartPartsAuthorizationBody | undefined,
    shareId: string,
    maxChunkBytes: number,
    allowSinglePart = false,
  ) {
    const request = this.parseMultipartInitialization(
      body,
      maxChunkBytes,
      allowSinglePart,
    );
    if (
      !Array.isArray(body?.parts) ||
      body.parts.length < 1 ||
      body.parts.length > MAX_MULTIPART_PART_AUTHORIZATIONS
    ) {
      throw new BadRequestException("Invalid multipart parts authorization");
    }

    const seenChunkIndexes = new Set<number>();
    const parts = body.parts.map((part) => {
      const chunkIndex =
        part && typeof part === "object"
          ? (part as { chunkIndex?: unknown }).chunkIndex
          : undefined;
      const contentLength =
        part && typeof part === "object"
          ? (part as { contentLength?: unknown }).contentLength
          : undefined;
      if (
        !Number.isSafeInteger(chunkIndex) ||
        !Number.isSafeInteger(contentLength) ||
        seenChunkIndexes.has(chunkIndex as number)
      ) {
        throw new BadRequestException("Invalid multipart parts authorization");
      }
      const expectedContentLength = getMultipartPartPayloadLength(
        request,
        chunkIndex as number,
      );
      if (contentLength !== expectedContentLength) {
        throw new BadRequestException(
          "Multipart part Content-Length does not match the declared layout",
        );
      }
      seenChunkIndexes.add(chunkIndex as number);
      return {
        partIndex: chunkIndex as number,
        contentLength: expectedContentLength,
      };
    });

    return this.fileService.authorizeMultipartPartsUpload(
      request,
      shareId,
      parts,
    );
  }

  @Post("multipart/complete")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  @UseGuards(CreateShareGuard, ShareOwnerGuard)
  async completeMultipartUpload(
    @Body() body: MultipartInitializationBody | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Req() req: Request,
  ) {
    const maxChunkBytes = getUploadChunkLimit(!!req.user);
    const request = this.parseMultipartInitialization(
      body,
      maxChunkBytes,
      true,
    );
    return this.fileService.completeMultipartUpload(request, shareId);
  }

  @Post()
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  @UseGuards(CreateShareGuard, ShareOwnerGuard)
  async create(
    @Query()
    query: {
      id: string;
      name?: string;
      relativePath?: string;
      chunkIndex: string;
      totalChunks: string;
      chunkSize?: string;
      encryptionChunkSize?: string;
      contentScheme?: string;
    },
    @Headers("x-file-name") headerFileName: string | undefined,
    @Headers("x-file-relative-path") headerRelativePath: string | undefined,
    @Headers("x-file-metadata") headerEncryptedMetadata: string | undefined,
    @Headers("content-length") contentLength: string | undefined,
    @Body() body: Buffer | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Req() req: Request,
  ) {
    // Prefer X-File-Name header over query param to avoid WAF false positives
    // on filenames that look like command injection (e.g. containing dashes/dots).
    const name = headerFileName
      ? this.decodeHeaderValue(headerFileName, "file name")
      : query.name;
    const relativePath = headerRelativePath
      ? this.decodeHeaderValue(headerRelativePath, "file relative path")
      : query.relativePath;
    // FILE_META_V1: base64url ciphertext, never URL-encoded and never sent in
    // the query string, where it would reach access logs.
    const encryptedMetadata = headerEncryptedMetadata || undefined;
    const maxChunkBytes = getUploadChunkLimit(!!req.user);
    const {
      id,
      parsedChunkIndex,
      parsedTotalChunks,
      parsedChunkSize,
      parsedEncryptionChunkSize,
      contentScheme,
    } = this.parseUploadQuery(query, maxChunkBytes);
    const headerBytes = contentHeaderBytes(contentScheme, parsedChunkIndex);

    // The first chunk uses application/octet-stream and negotiates the
    // transport. Subsequent S3 chunks use this unparsed media type so the
    // incoming request can be piped directly to UploadPart instead of being
    // fully buffered by Express first.
    if (this.isStreamingUpload(req)) {
      const parsedContentLength = this.parseStreamingContentLength(
        contentLength,
        maxChunkBytes,
        parsedChunkSize,
        parsedEncryptionChunkSize,
        headerBytes,
      );
      return await this.fileService.createStream(
        req,
        parsedContentLength,
        { index: parsedChunkIndex, total: parsedTotalChunks },
        { id, name, relativePath, encryptedMetadata, contentScheme },
        shareId,
        parsedChunkSize,
        parsedEncryptionChunkSize,
      );
    }

    this.assertChunkBodySize(
      body,
      maxChunkBytes,
      parsedChunkSize,
      parsedEncryptionChunkSize,
      headerBytes,
    );

    // Data can be empty if the file is empty
    return await this.fileService.create(
      body!,
      { index: parsedChunkIndex, total: parsedTotalChunks },
      { id, name, relativePath, encryptedMetadata, contentScheme },
      shareId,
      parsedChunkSize,
      parsedEncryptionChunkSize,
    );
  }

  // Companion only receives a share-scoped token, never the owner's web session.
  @Post("bridge/multipart/init")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  async initializeMultipartViaBridge(
    @Body() body: MultipartInitializationBody | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Headers("authorization") authorization: string | undefined,
  ) {
    await this.bridgeUploadTokenService.validateToken(
      shareId,
      this.getBearerToken(authorization),
    );
    const request = this.parseMultipartInitialization(
      body,
      MAX_UPLOAD_CHUNK_BYTES,
      true,
    );
    return this.fileService.initializeMultipartUpload(request, shareId);
  }

  @Post("bridge/multipart/part-urls")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  async authorizeMultipartPartsViaBridge(
    @Body() body: MultipartPartsAuthorizationBody | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Headers("authorization") authorization: string | undefined,
  ) {
    await this.bridgeUploadTokenService.validateToken(
      shareId,
      this.getBearerToken(authorization),
    );
    return this.authorizeMultipartParts(
      body,
      shareId,
      MAX_UPLOAD_CHUNK_BYTES,
      true,
    );
  }

  @Post("bridge/multipart/complete")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  async completeMultipartViaBridge(
    @Body() body: MultipartInitializationBody | undefined,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Headers("authorization") authorization: string | undefined,
  ) {
    await this.bridgeUploadTokenService.validateToken(
      shareId,
      this.getBearerToken(authorization),
    );
    const request = this.parseMultipartInitialization(
      body,
      MAX_UPLOAD_CHUNK_BYTES,
      true,
    );
    return this.fileService.completeMultipartUpload(request, shareId);
  }

  @Post("bridge")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  async createViaBridge(
    @Query()
    query: {
      id: string;
      name?: string;
      relativePath?: string;
      chunkIndex: string;
      totalChunks: string;
      chunkSize?: string;
      encryptionChunkSize?: string;
      contentScheme?: string;
    },
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-file-name") headerFileName: string | undefined,
    @Headers("x-file-relative-path") headerRelativePath: string | undefined,
    @Headers("x-file-metadata") headerEncryptedMetadata: string | undefined,
    @Body() body: Buffer,
    @Param("shareId", SafeIdPipe) shareId: string,
  ) {
    const token = this.getBearerToken(authorization);
    await this.bridgeUploadTokenService.validateToken(shareId, token);

    const name = headerFileName
      ? this.decodeHeaderValue(headerFileName, "file name")
      : query.name;
    const relativePath = headerRelativePath
      ? this.decodeHeaderValue(headerRelativePath, "file relative path")
      : query.relativePath;
    // FILE_META_V1: base64url ciphertext, never URL-encoded and never sent in
    // the query string, where it would reach access logs.
    const encryptedMetadata = headerEncryptedMetadata || undefined;
    const {
      id,
      parsedChunkIndex,
      parsedTotalChunks,
      parsedChunkSize,
      parsedEncryptionChunkSize,
      contentScheme,
    } = this.parseUploadQuery(query, MAX_UPLOAD_CHUNK_BYTES);
    this.assertChunkBodySize(
      body,
      MAX_UPLOAD_CHUNK_BYTES,
      parsedChunkSize,
      parsedEncryptionChunkSize,
      contentHeaderBytes(contentScheme, parsedChunkIndex),
    );

    return await this.fileService.create(
      body,
      { index: parsedChunkIndex, total: parsedTotalChunks },
      { id, name, relativePath, encryptedMetadata, contentScheme },
      shareId,
      parsedChunkSize,
      parsedEncryptionChunkSize,
    );
  }

  private decodeHeaderValue(value: string, label: string): string {
    try {
      return decodeURIComponent(value);
    } catch {
      throw new BadRequestException(`Invalid ${label} header`);
    }
  }

  private parseMultipartInitialization(
    body: MultipartInitializationBody | undefined,
    maxChunkBytes: number,
    allowSinglePart = false,
  ): ParsedMultipartInitialization {
    if (!body || typeof body !== "object") {
      throw new BadRequestException("Missing multipart initialization body");
    }
    const {
      id,
      name,
      relativePath,
      encryptedMetadata,
      totalChunks,
      fileSize,
      chunkSize,
      initialChunkSize,
      encryptionChunkSize,
      contentScheme,
    } = body;
    if (typeof id !== "string" || typeof name !== "string") {
      throw new BadRequestException("Invalid multipart file metadata");
    }
    if (
      relativePath !== undefined &&
      relativePath !== null &&
      typeof relativePath !== "string"
    ) {
      throw new BadRequestException("Invalid multipart relative path");
    }
    if (
      encryptedMetadata !== undefined &&
      encryptedMetadata !== null &&
      typeof encryptedMetadata !== "string"
    ) {
      throw new BadRequestException("Invalid multipart file metadata");
    }
    const singlePart =
      allowSinglePart &&
      totalChunks === 1 &&
      (fileSize as number) <= (chunkSize as number) &&
      initialChunkSize === chunkSize;
    if (
      !Number.isSafeInteger(fileSize) ||
      (fileSize as number) <= 0 ||
      !Number.isSafeInteger(chunkSize) ||
      (chunkSize as number) < S3_MIN_MULTIPART_PART_BYTES ||
      (chunkSize as number) > maxChunkBytes ||
      !Number.isSafeInteger(initialChunkSize) ||
      (initialChunkSize as number) < S3_MIN_MULTIPART_PART_BYTES ||
      (initialChunkSize as number) > (chunkSize as number) ||
      (!singlePart && (fileSize as number) <= (initialChunkSize as number)) ||
      !Number.isSafeInteger(totalChunks) ||
      (totalChunks as number) < (singlePart ? 1 : 2) ||
      (totalChunks as number) > 10_000
    ) {
      throw new BadRequestException("Invalid multipart layout");
    }

    const expectedTotalChunks =
      1 +
      Math.ceil(
        ((fileSize as number) - (initialChunkSize as number)) /
          (chunkSize as number),
      );
    if (totalChunks !== expectedTotalChunks) {
      throw new BadRequestException("Invalid multipart part count");
    }

    const parsedContentScheme = parseContentScheme(contentScheme);
    let parsedEncryptionChunkSize: number | undefined;
    if (encryptionChunkSize !== undefined && encryptionChunkSize !== null) {
      if (
        !Number.isSafeInteger(encryptionChunkSize) ||
        (encryptionChunkSize as number) < 1_000_000 ||
        (encryptionChunkSize as number) > (chunkSize as number) ||
        (chunkSize as number) % (encryptionChunkSize as number) !== 0 ||
        (initialChunkSize as number) % (encryptionChunkSize as number) !== 0
      ) {
        throw new BadRequestException("Invalid multipart encryption layout");
      }
      parsedEncryptionChunkSize = encryptionChunkSize as number;
    }

    return {
      id,
      name,
      relativePath: typeof relativePath === "string" ? relativePath : undefined,
      ...(typeof encryptedMetadata === "string" && { encryptedMetadata }),
      totalChunks: totalChunks as number,
      fileSize: fileSize as number,
      chunkSize: chunkSize as number,
      initialChunkSize: initialChunkSize as number,
      encryptionChunkSize: parsedEncryptionChunkSize,
      ...(parsedContentScheme && { contentScheme: parsedContentScheme }),
    };
  }

  private parseUploadQuery(
    query: {
      id: string;
      name?: string;
      relativePath?: string;
      chunkIndex: string;
      totalChunks: string;
      chunkSize?: string;
      encryptionChunkSize?: string;
      contentScheme?: string;
    },
    maxChunkBytes: number,
  ) {
    const { id, chunkIndex, totalChunks, chunkSize, encryptionChunkSize } =
      query;
    const contentScheme = parseContentScheme(query.contentScheme);
    const parsedChunkIndex = parseInt(chunkIndex, 10);
    const parsedTotalChunks = parseInt(totalChunks, 10);
    const parsedChunkSize = chunkSize ? parseInt(chunkSize, 10) : undefined;
    const parsedEncryptionChunkSize = encryptionChunkSize
      ? parseInt(encryptionChunkSize, 10)
      : undefined;

    if (
      !Number.isFinite(parsedChunkIndex) ||
      !Number.isFinite(parsedTotalChunks) ||
      parsedTotalChunks < 1 ||
      parsedTotalChunks > 10000 ||
      parsedChunkIndex < 0 ||
      parsedChunkIndex >= parsedTotalChunks
    ) {
      throw new BadRequestException("Invalid chunk parameters");
    }

    if (
      parsedChunkSize !== undefined &&
      (!Number.isFinite(parsedChunkSize) ||
        parsedChunkSize < 1 ||
        parsedChunkSize > maxChunkBytes)
    ) {
      throw new BadRequestException("Invalid chunkSize parameter");
    }

    if (
      parsedEncryptionChunkSize !== undefined &&
      (!Number.isFinite(parsedEncryptionChunkSize) ||
        parsedEncryptionChunkSize < 1_000_000 ||
        parsedEncryptionChunkSize > (parsedChunkSize ?? maxChunkBytes) ||
        parsedChunkSize === undefined ||
        parsedChunkSize % parsedEncryptionChunkSize !== 0)
    ) {
      throw new BadRequestException("Invalid encryptionChunkSize parameter");
    }

    return {
      id,
      parsedChunkIndex,
      parsedTotalChunks,
      parsedChunkSize,
      parsedEncryptionChunkSize,
      contentScheme,
    };
  }

  private isStreamingUpload(req: Request): boolean {
    return (
      req.headers["content-type"]?.split(";", 1)[0]?.trim().toLowerCase() ===
      STREAMING_UPLOAD_CONTENT_TYPE
    );
  }

  private parseStreamingContentLength(
    contentLength: string | undefined,
    maxChunkBytes: number,
    declaredChunkSize?: number,
    encryptionChunkSize?: number,
    headerBytes = 0,
  ): number {
    if (!contentLength || !/^\d+$/.test(contentLength)) {
      throw new BadRequestException(
        "A valid Content-Length header is required for streaming uploads",
      );
    }

    const parsed = Number(contentLength);
    const maxPayloadBytes = getMaxUploadPayloadBytes(
      maxChunkBytes,
      declaredChunkSize,
      encryptionChunkSize,
      headerBytes,
    );
    if (!Number.isSafeInteger(parsed) || parsed > maxPayloadBytes) {
      throw new PayloadTooLargeException(
        `Upload chunk exceeds the ${maxChunkBytes}-byte limit`,
      );
    }
    return parsed;
  }

  private assertChunkBodySize(
    body: Buffer | undefined,
    maxChunkBytes: number,
    declaredChunkSize?: number,
    encryptionChunkSize?: number,
    headerBytes = 0,
  ) {
    if (!Buffer.isBuffer(body)) {
      throw new BadRequestException("Missing upload chunk body");
    }
    const maxPayloadBytes = getMaxUploadPayloadBytes(
      maxChunkBytes,
      declaredChunkSize,
      encryptionChunkSize,
      headerBytes,
    );
    if (body.byteLength > maxPayloadBytes) {
      throw new PayloadTooLargeException(
        `Upload chunk exceeds the ${maxChunkBytes}-byte limit`,
      );
    }
  }

  private getBearerToken(authorization?: string): string {
    if (typeof authorization !== "string") {
      throw new BadRequestException("Missing Bridge upload token");
    }
    const parts = authorization.trim().split(/\s+/u);
    if (
      parts.length !== 2 ||
      parts[0].toLowerCase() !== "bearer" ||
      !parts[1]
    ) {
      throw new BadRequestException("Missing Bridge upload token");
    }
    return parts[1];
  }

  @Get("zip")
  @Throttle({ default: { limit: 5, ttl: minutes(1) } })
  @UseGuards(FileSecurityGuard)
  async getZip(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param("shareId", SafeIdPipe) shareId: string,
  ) {
    const zipStream = await this.fileService.getZip(shareId);

    // Zip = always a real download -> trigger notification
    const share = await this.prisma.share.findUnique({
      where: { id: shareId },
    });
    if (share) {
      const isRegistered = !!(req as unknown as { user?: User }).user;
      void this.downloadNotificationService.onDownload(share, isRegistered);

      // Log team activity for team-folder zip downloads
      if (share.teamFolderId) {
        const folder = await this.prisma.teamFolder.findUnique({
          where: { id: share.teamFolderId },
          select: { teamId: true },
        });
        if (folder) {
          const downloader = (req as unknown as { user?: User }).user;
          this.prisma.teamAccessLog
            .create({
              data: {
                teamId: folder.teamId,
                action: "DOWNLOAD",
                actorEmail: downloader?.email || "anonymous",
                actorName: downloader?.username || undefined,
                fileName: `${shareId}.zip`,
                folderId: share.teamFolderId,
              },
            })
            .catch(() => this.logger.error("Failed to log DOWNLOAD (zip)"));
        }
      }
    }

    res.set({
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition(`${shareId}.zip`),
      "Cache-Control":
        "private, no-cache, no-store, must-revalidate, no-transform",
      Pragma: "no-cache",
      "X-Accel-Buffering": "no",
    });

    return streamUntilClientLeaves(res, zipStream);
  }

  @Get(":fileId")
  @UseGuards(FileSecurityGuard)
  async getFile(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Param("fileId", SafeIdPipe) fileId: string,
    @Query("download") download = "true",
    @Headers("x-download-resume") downloadResume?: string,
  ) {
    const authorizedShare = (
      req as Request & {
        authorizedShare?: Share;
      }
    ).authorizedShare;

    // Read trusted metadata before opening any local/S3 object stream. This
    // lets us validate Range and return 416 without issuing a wasteful full
    // GetObject that would immediately be destroyed.
    const fileMetaData = await this.prisma.file.findFirst({
      where: { id: fileId, shareId },
      select: {
        name: true,
        size: true,
        encryptionChunkSize: true,
      },
    });
    if (!fileMetaData) throw new NotFoundException("File not found");

    const fileSize = Number(fileMetaData.size);
    if (!Number.isSafeInteger(fileSize) || fileSize < 0) {
      throw new InternalServerErrorException("Invalid stored file size");
    }

    const rangeHeader = req.headers.range;
    const range = rangeHeader
      ? parseSingleByteRange(rangeHeader, fileSize)
      : undefined;
    if (rangeHeader && !range) {
      res.status(416).set({
        "Content-Range": `bytes */${fileSize}`,
        "Accept-Ranges": "bytes",
      });
      res.end();
      return;
    }

    const detectedMime =
      mime?.lookup?.(fileMetaData.name) || "application/octet-stream";

    // MIME types that can execute scripts when rendered inline by a
    // browser.  Force download to prevent XSS even if CSP:sandbox
    // already blocks scripts (defense-in-depth).
    const DANGEROUS_MIME_TYPES = new Set([
      "image/svg+xml",
      "text/html",
      "application/xhtml+xml",
      "application/xml",
      "text/xml",
    ]);
    const forceDownload =
      download === "true" || DANGEROUS_MIME_TYPES.has(detectedMime);
    const isResumeRequest =
      downloadResume === "1" && !!range && range.start > 0;

    // For attachment downloads use application/octet-stream so that
    // intermediary proxies / WAFs (SafeLine, nginx gzip) do not try to
    // inspect, buffer, or compress the response body.  The browser uses
    // the filename from Content-Disposition, not Content-Type.
    const contentType = forceDownload
      ? "application/octet-stream"
      : detectedMime;

    // Open exactly one object stream, already scoped to the requested range.
    const file = await this.fileService.get(
      shareId,
      fileId,
      range,
      authorizedShare?.storageProvider,
    );

    // Only trigger download notification for actual downloads, not previews.
    if (forceDownload && authorizedShare && !isResumeRequest) {
      this.recordFileDownload(
        req,
        authorizedShare,
        fileId,
        fileMetaData.name,
        fileMetaData.size,
      );
    }

    if (range) {
      const disposition = forceDownload
        ? contentDisposition(fileMetaData.name)
        : contentDisposition(fileMetaData.name, { type: "inline" });

      const rangeHeaders: Record<string, string | number> = {
        "Content-Type": forceDownload
          ? "application/octet-stream"
          : contentType,
        "Content-Range": `bytes ${range.start}-${range.end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": range.end - range.start + 1,
        "Content-Disposition": disposition,
        "Cache-Control":
          "private, no-cache, no-store, must-revalidate, no-transform",
        Pragma: "no-cache",
        "X-Accel-Buffering": "no",
      };
      // CSP sandbox only for inline preview (document context).
      // Setting it on fetch() responses causes WebKit to abort the stream.
      if (!forceDownload) {
        rangeHeaders["Content-Security-Policy"] = "sandbox";
      }
      if (fileMetaData.encryptionChunkSize) {
        rangeHeaders["X-Encryption-Chunk-Size"] =
          fileMetaData.encryptionChunkSize;
      }
      res.status(206).set(rangeHeaders);

      return streamUntilClientLeaves(res, file.file);
    }

    // --- Full response ---
    const headers: Record<string, string | number> = {
      "Content-Type": contentType,
      "Content-Length": fileSize,
      "Accept-Ranges": "bytes",
      "Cache-Control":
        "private, no-cache, no-store, must-revalidate, no-transform",
      Pragma: "no-cache",
      "X-Accel-Buffering": "no",
    };

    // CSP sandbox only for inline preview (document context).
    // Setting it on fetch() responses causes WebKit to abort the stream.
    if (!forceDownload) {
      headers["Content-Security-Policy"] = "sandbox";
    }
    if (fileMetaData.encryptionChunkSize) {
      headers["X-Encryption-Chunk-Size"] = fileMetaData.encryptionChunkSize;
    }

    if (forceDownload) {
      headers["Content-Disposition"] = contentDisposition(fileMetaData.name);
    } else {
      headers["Content-Disposition"] = contentDisposition(fileMetaData.name, {
        type: "inline",
      });
    }

    res.set(headers);

    return streamUntilClientLeaves(res, file.file);
  }

  @Get(":fileId/direct")
  @Throttle({ default: { limit: 1_000, ttl: hours(1) } })
  @UseGuards(FileSecurityGuard)
  async authorizeDirectDownload(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Param("fileId", SafeIdPipe) fileId: string,
    @Query("download") download = "true",
  ) {
    const authorizedShare = (
      req as Request & {
        authorizedShare?: Share;
      }
    ).authorizedShare;
    const authorization = await this.fileService.authorizeBrowserDownload(
      shareId,
      fileId,
      authorizedShare?.storageProvider,
      download === "true",
    );
    res.set({
      "Cache-Control": "private, no-cache, no-store, must-revalidate",
      Pragma: "no-cache",
    });
    // A signed URL may be asked for again without any byte being fetched:
    // one record per visitor and file in a short window.
    if (
      authorization.direct &&
      authorization.forceDownload &&
      authorizedShare &&
      this.firstAuthorization(req, shareId, fileId)
    ) {
      this.recordFileDownload(
        req,
        authorizedShare,
        fileId,
        authorization.fileName,
        String(authorization.size),
      );
    }
    return authorization;
  }

  private readonly recentAuthorizations = new Map<string, number>();

  private firstAuthorization(req: Request, shareId: string, fileId: string) {
    const now = Date.now();
    for (const [key, at] of this.recentAuthorizations) {
      if (now - at < DIRECT_DOWNLOAD_RECORD_WINDOW_MS) break;
      this.recentAuthorizations.delete(key);
    }
    const visitor = (req as unknown as { user?: User }).user?.id ?? req.ip;
    const key = `${visitor}:${shareId}:${fileId}`;
    if (this.recentAuthorizations.has(key)) return false;
    if (this.recentAuthorizations.size >= 10_000) {
      const oldest = this.recentAuthorizations.keys().next().value;
      if (oldest !== undefined) this.recentAuthorizations.delete(oldest);
    }
    this.recentAuthorizations.set(key, now);
    return true;
  }

  private recordFileDownload(
    req: Request,
    share: Share,
    fileId: string,
    fileName: string,
    fileSize: string,
  ): void {
    const isRegistered = !!(req as unknown as { user?: User }).user;
    void this.downloadNotificationService
      .onDownload(share, isRegistered)
      .catch(() => this.logger.error("Failed to record download"));

    // Audit I/O must not delay authorization or the first response byte.
    if (share.teamFolderId) {
      void (async () => {
        const [folder, file] = await Promise.all([
          this.prisma.teamFolder.findUnique({
            where: { id: share.teamFolderId! },
            select: { teamId: true },
          }),
          this.prisma.file.findFirst({
            where: { id: fileId, shareId: share.id },
            select: {
              id: true,
              shareId: true,
              metadataScheme: true,
              encryptedMetadata: true,
            },
          }),
        ]);
        if (folder) {
          const downloader = (req as unknown as { user?: User }).user;
          await this.prisma.teamAccessLog.create({
            data: {
              teamId: folder.teamId,
              action: "DOWNLOAD",
              actorEmail: downloader?.email || "anonymous",
              actorName: downloader?.username || undefined,
              fileName,
              fileSize: BigInt(fileSize),
              folderId: share.teamFolderId,
              // FILE_META_V1: the encrypted name, so the activity can still
              // show it once the file is deleted.
              metadata: file ? serializeActivityNames([file]) : undefined,
            },
          });
        }
      })().catch(() => this.logger.error("Failed to log DOWNLOAD"));
    }
  }

  @Delete(":fileId")
  @Throttle({ default: { limit: 50, ttl: minutes(1) } })
  @UseGuards(ShareOwnerGuard)
  async remove(
    @Param("fileId", SafeIdPipe) fileId: string,
    @Param("shareId", SafeIdPipe) shareId: string,
  ) {
    // Log team activity before deletion
    const share = await this.prisma.share.findUnique({
      where: { id: shareId },
    });
    if (share?.teamFolderId) {
      const folder = await this.prisma.teamFolder.findUnique({
        where: { id: share.teamFolderId },
        select: { teamId: true },
      });
      const file = await this.prisma.file.findFirst({
        where: { id: fileId, shareId },
        select: { name: true, size: true },
      });
      if (folder && file) {
        this.prisma.teamAccessLog
          .create({
            data: {
              teamId: folder.teamId,
              action: "FILE_DELETE",
              actorEmail: share.creatorId || "unknown",
              fileName: file.name,
              fileSize: file.size ? BigInt(file.size) : undefined,
              folderId: share.teamFolderId,
            },
          })
          .catch(() => this.logger.error("Failed to log FILE_DELETE"));

        // Notify team members about the deletion
        if (share.creatorId) {
          this.teamNotificationService
            .notifyTeamMembers(folder.teamId, share.creatorId, "FILE_DELETED", {
              folderId: share.teamFolderId!,
            })
            .catch(() =>
              this.logger.error("Failed to notify team on file delete"),
            );
        }
      }
    }

    await this.fileService.remove(shareId, fileId);
  }

  @Put(":fileId/reencrypt")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  @UseGuards(ShareOwnerGuard)
  async reencrypt(
    @Query()
    query: {
      chunkIndex: string;
      totalChunks: string;
      rotationId?: string;
      encryptionChunkSize?: string;
      sessionId?: string;
      contentScheme?: string;
    },
    @Body() body: Buffer,
    @Param("shareId", SafeIdPipe) shareId: string,
    @Param("fileId", SafeIdPipe) fileId: string,
    @Req() req: Request,
    @Headers("x-file-metadata") headerEncryptedMetadata?: string,
  ) {
    const parseUnsignedInteger = (value: unknown): number =>
      typeof value === "string" && /^(?:0|[1-9][0-9]*)$/u.test(value)
        ? Number(value)
        : Number.NaN;
    const chunkIndex = parseUnsignedInteger(query.chunkIndex);
    const totalChunks = parseUnsignedInteger(query.totalChunks);
    const encryptionChunkSize = query.encryptionChunkSize
      ? parseUnsignedInteger(query.encryptionChunkSize)
      : undefined;
    if (query.sessionId !== undefined && typeof query.sessionId !== "string") {
      throw new BadRequestException("Invalid re-encryption session ID");
    }
    const reencryptSessionId = query.sessionId || "legacy";
    const contentScheme = parseContentScheme(query.contentScheme);

    if (
      !Number.isFinite(chunkIndex) ||
      !Number.isFinite(totalChunks) ||
      totalChunks < 1 ||
      totalChunks > 10000 ||
      chunkIndex < 0 ||
      chunkIndex >= totalChunks
    ) {
      throw new BadRequestException("Invalid chunk parameters");
    }

    if (
      encryptionChunkSize !== undefined &&
      (!Number.isSafeInteger(encryptionChunkSize) ||
        encryptionChunkSize < 1_000_000 ||
        encryptionChunkSize > MAX_UPLOAD_CHUNK_BYTES)
    ) {
      throw new BadRequestException("Invalid encryptionChunkSize parameter");
    }
    if (
      query.sessionId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        query.sessionId,
      )
    ) {
      throw new BadRequestException("Invalid re-encryption session ID");
    }

    // Large rotations use adaptive multipart parts (up to the authenticated
    // upload cap) to remain below S3's 10,000-part limit.
    const maxReencryptPayloadBytes = getMaxUploadPayloadBytes(
      MAX_UPLOAD_CHUNK_BYTES,
      MAX_UPLOAD_CHUNK_BYTES,
      encryptionChunkSize,
      contentHeaderBytes(contentScheme, chunkIndex),
    );
    if (!Buffer.isBuffer(body)) {
      throw new BadRequestException("Missing re-encryption chunk body");
    }
    if (body.byteLength > maxReencryptPayloadBytes) {
      throw new BadRequestException("Chunk payload too large");
    }

    // A K_master rotation only rewraps K_share: SHARE_DEK_V1 ciphertext must
    // stay byte-identical so that recipient links keep working. Refuse any
    // client, current or older, that tries to rewrite it.
    const shareScheme = await this.prisma.share.findUnique({
      where: { id: shareId },
      select: { cryptoScheme: true, teamFolderId: true },
    });
    if (shareScheme?.cryptoScheme === SHARE_DEK_V1) {
      throw new ConflictException(
        "SHARE_DEK_V1 files are never re-encrypted",
        "share_dek_reencrypt_refused",
      );
    }

    // A Team key rotation also rewrites an encrypted file name: the last
    // chunk carries it under the new key, so the name and the content switch
    // keys together. Readable names never travel here.
    const isLastChunk = chunkIndex === totalChunks - 1;
    const fileScheme = await this.prisma.file.findFirst({
      where: { id: fileId, shareId },
      select: { metadataScheme: true },
    });
    const upgradesName =
      !!fileScheme &&
      fileScheme.metadataScheme == null &&
      contentScheme === 2 &&
      headerEncryptedMetadata !== undefined;
    const rewritesName =
      fileScheme?.metadataScheme === FILE_META_V1 || upgradesName;
    if (headerEncryptedMetadata && !rewritesName) {
      throw new BadRequestException(
        "Encrypted file names are not enabled for this file",
        "file_metadata_not_allowed",
      );
    }
    if (
      rewritesName &&
      isLastChunk &&
      !isValidEncryptedMetadata(headerEncryptedMetadata)
    ) {
      throw new BadRequestException(
        "The re-encrypted file name is required with the last chunk",
        "file_metadata_required",
      );
    }

    if (shareScheme?.teamFolderId && !query.rotationId) {
      throw new BadRequestException("An active Team key rotation is required");
    }
    if (
      query.rotationId !== undefined &&
      typeof query.rotationId !== "string"
    ) {
      throw new BadRequestException("Invalid Team key rotation context");
    }
    if (query.rotationId && !fileScheme) {
      throw new NotFoundException("File not found in this share");
    }
    const rotation =
      query.rotationId && isLastChunk
        ? await this.beginTeamRotationWrite(
            query.rotationId,
            shareId,
            (req as unknown as { user?: User }).user?.id,
          )
        : null;

    await this.fileService.replaceFileContent(
      body,
      { index: chunkIndex, total: totalChunks },
      fileId,
      shareId,
      encryptionChunkSize,
      reencryptSessionId,
      contentScheme,
      rewritesName && isLastChunk ? headerEncryptedMetadata : undefined,
    );

    if (rotation) await this.recordTeamRotationFile(rotation.id, fileId);
  }

  /**
   * Team key rotation of an empty FILE_META_V1 file: there is no content to
   * re-encrypt, only its name moves to the new key. Files with content take
   * their new name with their last re-encrypted chunk instead.
   */
  @Put(":fileId/reencrypt-name")
  @Throttle({ default: { limit: 10_000, ttl: hours(1) } })
  @UseGuards(ShareOwnerGuard)
  async reencryptName(
    @Query() query: { rotationId?: string },
    @Param("shareId", SafeIdPipe) shareId: string,
    @Param("fileId", SafeIdPipe) fileId: string,
    @Req() req: Request,
    @Headers("x-file-metadata") headerEncryptedMetadata?: string,
  ) {
    if (typeof query.rotationId !== "string") {
      throw new BadRequestException("Invalid Team key rotation context");
    }
    const file = await this.prisma.file.findFirst({
      where: { id: fileId, shareId },
      select: { metadataScheme: true, size: true },
    });
    if (file?.metadataScheme !== FILE_META_V1 || file.size !== "0") {
      throw new BadRequestException(
        "Only an empty file with an encrypted name is renamed alone",
        "file_metadata_not_allowed",
      );
    }
    if (!isValidEncryptedMetadata(headerEncryptedMetadata)) {
      throw new BadRequestException(
        "The re-encrypted file name is required",
        "file_metadata_required",
      );
    }
    const rotation = await this.beginTeamRotationWrite(
      query.rotationId,
      shareId,
      (req as unknown as { user?: User }).user?.id,
    );
    await this.prisma.file.update({
      where: { id: fileId },
      data: { encryptedMetadata: headerEncryptedMetadata },
    });
    await this.recordTeamRotationFile(rotation.id, fileId);
  }

  private async beginTeamRotationWrite(
    rotationId: string,
    shareId: string,
    userId?: string,
  ) {
    if (!/^[0-9a-f-]{36}$/i.test(rotationId) || !userId) {
      throw new BadRequestException("Invalid Team key rotation context");
    }
    const share = await this.prisma.share.findFirst({
      where: { id: shareId, teamFolderId: { not: null }, isE2EEncrypted: true },
      select: { teamFolder: { select: { teamId: true } } },
    });
    const teamId = share?.teamFolder?.teamId;
    if (!teamId) {
      throw new BadRequestException("File is not part of an E2E Team share");
    }
    const written = await this.prisma.teamKeyRotation.updateMany({
      where: {
        id: rotationId,
        teamId,
        startedById: userId,
        status: { in: activeTeamRotationStatuses },
        team: {
          members: {
            some: {
              userId,
              isActive: true,
              role: { in: ["OWNER", "ADMIN"] },
              wrappedTeamKey: { not: null },
            },
          },
        },
      },
      data: { contentRewriteStarted: true },
    });
    if (written.count !== 1) {
      throw new ConflictException("Team key rotation is not active");
    }
    return { id: rotationId };
  }

  private async recordTeamRotationFile(rotationId: string, fileId: string) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const rotation = await this.prisma.teamKeyRotation.findFirst({
        where: { id: rotationId, status: { in: activeTeamRotationStatuses } },
        select: { completedFileIds: true, status: true },
      });
      if (!rotation) break;
      const completed: string[] = JSON.parse(rotation.completedFileIds);
      if (completed.includes(fileId)) return;
      completed.push(fileId);
      const written = await this.prisma.teamKeyRotation.updateMany({
        where: {
          id: rotationId,
          status: rotation.status,
          completedFileIds: rotation.completedFileIds,
        },
        data: {
          completedFileIds: JSON.stringify(completed),
          processedFiles: completed.length,
          status: "REENCRYPTING",
          failedFiles: 0,
          errorMessage: null,
        },
      });
      if (written.count === 1) return;
    }
    throw new ConflictException(
      "Rotation progress changed, reload and resume it",
    );
  }
}
