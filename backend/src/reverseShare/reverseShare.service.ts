import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import { findByToken, openToken, sealToken } from "../config/account-secrets";
import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "src/config/config.service";
import { FileService } from "src/file/file.service";
import { PrismaService } from "src/prisma/prisma.service";
import {
  isNeverExpiresDate,
  parseRelativeDateToAbsolute,
} from "src/utils/date.util";
import { isValidEncryptedReverseShareName } from "src/file/file-metadata-scheme";
import { CreateReverseShareDTO } from "./dto/createReverseShare.dto";
import { UpdateReverseShareDTO } from "./dto/updateReverseShare.dto";
import { assertWithinCap, ownerCapOf } from "./owner-limit.util";
import { isUploadWindowClosed } from "src/share/share-expiration.util";

@Injectable()
export class ReverseShareService {
  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    private fileService: FileService,
  ) {}

  async create(
    data: CreateReverseShareDTO,
    creatorId: string,
    encryptedNameAllowed = false,
  ) {
    const expirationDate = parseRelativeDateToAbsolute(data.shareExpiration);
    if (data.maxShareDuration) {
      await this.assertWithinOwnerLimit(
        creatorId,
        parseRelativeDateToAbsolute(data.maxShareDuration),
      );
    }

    // An encrypted name needs K_rs, replaces the readable one and follows the
    // owner's FILE_META_V1_REVERSE_SHARE_WRITE selection.
    if (data.encryptedName !== undefined) {
      if (!encryptedNameAllowed || !data.encryptedReverseShareKey) {
        throw new BadRequestException("reverse_share_name_not_allowed");
      }
      if (data.name || !isValidEncryptedReverseShareName(data.encryptedName)) {
        throw new BadRequestException("reverse_share_name_invalid");
      }
    }

    // Reverse share link expiration is independent from individual share
    // expiration (share.maxExpiration).  The link expiration controls how
    // long the upload URL stays valid; the share expiration controls how
    // long uploaded files remain accessible.  A "personal" RS link can
    // be set to never expire regardless of the share max-expiration config.

    const globalMaxShareSize = this.config.get("share.maxSize");

    if (globalMaxShareSize < Number(data.maxShareSize))
      throw new BadRequestException(
        `Max share size can't be greater than ${globalMaxShareSize} bytes.`,
      );

    const reverseShare = await this.prisma.reverseShare.create({
      data: {
        token: sealToken("reverseShare", randomUUID()),
        name: data.name,
        shareExpiration: expirationDate,
        maxShareDuration: data.maxShareDuration ?? null,
        remainingUses: data.maxUseCount,
        maxShareSize: data.maxShareSize,
        sendEmailNotification: data.sendEmailNotification,
        simplified: data.simplified,
        publicAccess: data.publicAccess,
        encryptedReverseShareKey: data.encryptedReverseShareKey || null,
        encryptedName: data.encryptedName || null,
        creatorId,
      },
    });

    return openToken("reverseShare", reverseShare.token);
  }

  async getByToken(reverseShareToken?: string) {
    if (!reverseShareToken) return null;

    const reverseShare = await findByToken(
      "reverseShare",
      reverseShareToken,
      (stored) =>
        this.prisma.reverseShare.findUnique({
          where: { token: stored },
        }),
    );

    return (
      reverseShare && {
        ...reverseShare,
        token: openToken("reverseShare", reverseShare.token),
      }
    );
  }
  /** Identity used by the rollout flags of the reverse share's owner. */
  async getCreatorIdentity(creatorId: string) {
    return this.prisma.user.findUnique({
      where: { id: creatorId },
      select: { id: true, email: true },
    });
  }

  async getAllByUser(userId: string) {
    const reverseShares = await this.prisma.reverseShare.findMany({
      where: {
        creatorId: userId,
        OR: [
          { shareExpiration: { gt: new Date() } },
          { shareExpiration: new Date(0) },
          { shares: { some: { uploadLocked: true } } },
        ],
      },
      orderBy: {
        shareExpiration: "desc",
      },
      include: {
        shares: {
          where: { uploadLocked: true },
          include: { creator: true, security: true, files: true },
        },
      },
    });

    return reverseShares.map((reverseShare) => ({
      ...reverseShare,
      token: openToken("reverseShare", reverseShare.token),
      shares: reverseShare.shares.map((share) => ({
        ...share,
        security: {
          maxViews: share.security?.maxViews,
          passwordProtected: !!share.security?.password,
        },
      })),
    }));
  }

  async canFinishUpload(reverseShareToken: string, shareId: string) {
    const reverseShare = await findByToken(
      "reverseShare",
      reverseShareToken,
      (stored) =>
        this.prisma.reverseShare.findUnique({
          where: { token: stored },
        }),
    );
    if (!reverseShare || isUploadWindowClosed(reverseShare.shareExpiration)) {
      return false;
    }
    const share = await this.prisma.share.findUnique({
      where: { id: shareId },
      select: { reverseShareId: true, uploadLocked: true },
    });
    return share?.reverseShareId === reverseShare.id && !share.uploadLocked;
  }

  async isValid(reverseShareToken: string) {
    const reverseShare = await findByToken(
      "reverseShare",
      reverseShareToken,
      (stored) =>
        this.prisma.reverseShare.findUnique({
          where: { token: stored },
        }),
    );

    if (!reverseShare) return false;

    const neverExpires = reverseShare.shareExpiration.getTime() === 0;
    const isExpired =
      !neverExpires && new Date() > reverseShare.shareExpiration;
    // Personal links (never-expiring) have unlimited uses
    const remainingUsesExceeded =
      !neverExpires && reverseShare.remainingUses <= 0;

    return !(isExpired || remainingUsesExceeded);
  }

  /** share.maxExpiration, set by the administrator, bounds other accounts. */
  private ownerLimit(creatorId: string) {
    return ownerCapOf(this.prisma, this.config, creatorId);
  }

  private async assertWithinOwnerLimit(creatorId: string, expiration: Date) {
    assertWithinCap(await this.ownerLimit(creatorId), expiration);
  }

  /**
   * Expiration of a share uploaded through a link, decided by its owner and
   * kept within the owner's current limit. Without a set lifetime a limited
   * link keeps the files until it ends, and an older permanent link keeps the
   * uploader's request up to the owner's default.
   */
  async shareExpirationFor(
    reverseShare: {
      creatorId: string;
      shareExpiration: Date;
      maxShareDuration: string | null;
    },
    requested: Date,
  ) {
    const cap = await this.ownerLimit(reverseShare.creatorId);
    const max = this.config.get("share.maxExpiration");
    const fallback = cap ? `${max.value}-${max.unit}` : "30-days";
    const ceiling = parseRelativeDateToAbsolute(fallback);
    const expiration = reverseShare.maxShareDuration
      ? parseRelativeDateToAbsolute(reverseShare.maxShareDuration)
      : !isNeverExpiresDate(reverseShare.shareExpiration)
        ? reverseShare.shareExpiration
        : isNeverExpiresDate(requested) || requested > ceiling
          ? ceiling
          : requested;
    return cap && (isNeverExpiresDate(expiration) || expiration > cap)
      ? cap
      : expiration;
  }

  /** Expiration of a share given a lifetime by its owner, within their limit. */
  lifetimeExpiration(ownerId: string, lifetime: string) {
    return this.shareExpirationFor(
      {
        creatorId: ownerId,
        shareExpiration: new Date(0),
        maxShareDuration: lifetime,
      },
      new Date(0),
    );
  }

  async update(id: string, data: UpdateReverseShareDTO) {
    const existing = await this.prisma.reverseShare.findUnique({
      where: { id },
    });

    if (!existing) throw new BadRequestException("Reverse share not found");

    const updateData: Prisma.ReverseShareUpdateInput = {};

    if (data.shareExpiration !== undefined) {
      // Personal links (never-expiring) must not have their expiration changed.
      if (existing.shareExpiration.getTime() === 0) {
        throw new BadRequestException(
          "Cannot modify expiration of a permanent personal link",
        );
      }
      updateData.shareExpiration = parseRelativeDateToAbsolute(
        data.shareExpiration,
      );
    }

    if (data.maxShareDuration !== undefined) {
      await this.assertWithinOwnerLimit(
        existing.creatorId,
        parseRelativeDateToAbsolute(data.maxShareDuration),
      );
      updateData.maxShareDuration = data.maxShareDuration;
    }

    if (data.encryptedReverseShareKey !== undefined) {
      updateData.encryptedReverseShareKey = data.encryptedReverseShareKey;
    }

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestException("No fields to update");
    }

    // RS link expiration is independent from share.maxExpiration (see create()).

    return this.prisma.reverseShare.update({
      where: { id },
      data: updateData,
    });
  }

  async remove(id: string) {
    const shares = await this.prisma.share.findMany({
      where: { reverseShare: { id } },
    });

    for (const share of shares) {
      await this.prisma.share.delete({ where: { id: share.id } });
      await this.fileService.deleteAllFiles(share.id);
    }

    await this.prisma.reverseShare.delete({ where: { id } });
  }
}
