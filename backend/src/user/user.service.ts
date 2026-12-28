import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { takeWriteLock } from "src/prisma/write-lock.util";
import {
  revokeMailedLinks,
  revokeSessions,
} from "src/auth/sessionRevocation.util";
import { Prisma } from "@prisma/client";
import * as argon from "argon2";
import * as crypto from "crypto";
import { Entry } from "ldapts";
import { AuthSignInDTO } from "src/auth/dto/authSignIn.dto";
import { EmailOutboxService } from "src/email/email-outbox.service";
import { EmailService } from "src/email/email.service";
import { EmailVerificationService } from "src/emailVerification/emailVerification.service";
import { PrismaService } from "src/prisma/prisma.service";
import { createUserUniqueConflictResponse } from "src/prisma/prisma-error.util";
import { ConfigService } from "../config/config.service";
import { FileService } from "../file/file.service";
import { CreateUserDTO } from "./dto/createUser.dto";
import { UpdateUserDto } from "./dto/updateUser.dto";

@Injectable()
export class UserSevice {
  private readonly logger = new Logger(UserSevice.name);

  constructor(
    private prisma: PrismaService,
    private emailService: EmailService,
    private emailVerificationService: EmailVerificationService,
    private fileService: FileService,
    private configService: ConfigService,
    private emailOutbox: EmailOutboxService,
  ) {}

  async list() {
    return await this.prisma.user.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: {
        teamMemberships: {
          where: { isActive: true },
          select: {
            id: true,
            role: true,
            team: { select: { id: true, name: true } },
          },
        },
      },
    });
  }

  /**
   * An administrator confirms, out of band, that the address belongs to the
   * user. The source is recorded so evidence never presents it as a link
   * confirmation.
   */
  async adminMarkEmailVerified(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException("User not found");
    return this.prisma.user.update({
      where: { id },
      data: {
        emailVerifiedAt: new Date(),
        emailVerificationSource: "ADMINISTRATOR",
        emailVerificationDeletionStartedAt: null,
      },
    });
  }

  async get(id: string) {
    return await this.prisma.user.findUnique({ where: { id } });
  }

  async create(dto: CreateUserDTO) {
    // Same contract as AuthService.signUp: no SMTP means an exempt account
    // rather than a provisioning request the operator cannot complete.
    const verificationRequired =
      this.emailVerificationService.isDeliveryAvailable();
    const verificationRequiredAt = new Date();
    let hash: string;
    let randomPassword: string | undefined;

    // The password can be undefined if the user is invited by an admin
    if (!dto.password) {
      this.emailVerificationService.assertDeliveryAvailable();
      randomPassword = crypto.randomUUID();
      hash = await argon.hash(randomPassword);
    } else {
      hash = await argon.hash(dto.password);
    }

    // Strip password from the DTO so it is not passed to Prisma user create.
    const { password: _pwd, ...userData } = dto;

    try {
      const user = await this.prisma.$transaction(async (transaction) => {
        const createdUser = await transaction.user.create({
          data: {
            ...userData,
            password: hash,
            emailVerificationRequiredAt: verificationRequiredAt,
            ...(verificationRequired
              ? {}
              : { emailVerifiedAt: verificationRequiredAt }),
          },
        });

        // Auto-create team for user in the same unit of work.
        await this.autoCreateTeamForUser(
          createdUser.id,
          createdUser.username,
          createdUser.email,
          transaction,
        );

        if (verificationRequired) {
          await this.emailVerificationService.issueInTransaction(
            transaction,
            createdUser,
          );
        }
        if (randomPassword) {
          await this.emailOutbox.enqueue(
            transaction,
            this.emailService.buildInviteEmail(dto.email, randomPassword),
            `admin-user-invite:${createdUser.id}`,
          );
        }
        return createdUser;
      });

      if (verificationRequired || randomPassword) {
        await this.emailOutbox.deliverPending();
      }

      return user;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code == "P2002") {
          throw new BadRequestException(createUserUniqueConflictResponse(e));
        }
      }
      throw e;
    }
  }

  async update(id: string, user: UpdateUserDto, administratorId?: string) {
    // Optional means absent: a null would erase the password, or fail on the
    // address, without any of the checks below.
    if (user.password === null || user.email === null) {
      throw new BadRequestException(
        "The password and email address cannot be removed",
      );
    }
    try {
      const current = await this.prisma.user.findUnique({ where: { id } });
      const emailChanged =
        !!current &&
        !!user.email &&
        user.email !== current.email &&
        !!current.emailVerificationRequiredAt;
      // Without SMTP the new address can never be confirmed, so the account
      // keeps the verification state it already had rather than being locked
      // out of an instance that cannot send it anything.
      const reverifyOnEmailChange =
        emailChanged && this.emailVerificationService.isDeliveryAvailable();
      const { password: _password, ...userData } = user as Record<
        string,
        unknown
      >;

      // A proven address says nothing about a new one: whatever happens to

      // the exemption, the proof accepted by the reinforced signature is lost.

      const addressChanged =
        !!current && !!user.email && user.email !== current.email;
      // An administrator proves their own changes like any other user: the
      // account page asks for the current password, 2FA and both mailboxes.
      if (administratorId === id && (addressChanged || user.password)) {
        throw new ForbiddenException(
          "Change your own email address or password from your account settings",
        );
      }
      const hash = user.password && (await argon.hash(user.password));

      const verificationData = reverifyOnEmailChange
        ? {
            // A still-unverified account keeps its original J+5/J+14 clock;
            // changing the address must never extend its grace period.
            emailVerificationRequiredAt: current.emailVerifiedAt
              ? new Date()
              : current.emailVerificationRequiredAt,
            emailVerifiedAt: null,
            emailVerificationDeletionStartedAt: null,
          }
        : {};

      const updated = await this.prisma.$transaction(async (tx) => {
        if (current?.isAdmin && user.isAdmin === false) {
          await this.assertAnotherAdministrator(tx, id);
        }
        const updated = await tx.user.update({
          where: { id },
          data: {
            ...(userData as Prisma.UserUpdateInput),
            password: hash,
            ...verificationData,
            ...(addressChanged ? { emailVerificationSource: null } : {}),
            // A new password restarts the sign-in failure count.
            ...(hash
              ? {
                  failedLoginAttempts: 0,
                  lockedUntil: null,
                  lastFailedLoginAt: null,
                }
              : {}),
          },
        });
        // Links mailed to the previous address, or issued before the new
        // password, no longer speak for the account. Nor do its sessions
        // once an administrator replaces the password.
        if (addressChanged || hash) {
          await tx.resetPasswordToken.deleteMany({ where: { userId: id } });
        }
        if (addressChanged) {
          await tx.emailChangeRequest.deleteMany({ where: { userId: id } });
          await tx.emailVerificationToken.deleteMany({ where: { userId: id } });
          await revokeMailedLinks(tx, id);
        }
        if (hash) await revokeSessions(tx, id);
        return updated;
      });
      if (administratorId && (addressChanged || hash)) {
        this.logger.warn(
          `Administrator ${administratorId} changed the ${addressChanged ? "email address" : "password"}${addressChanged && hash ? " and password" : ""} of user ${id}`,
        );
      }
      if (
        administratorId &&
        current &&
        user.isAdmin !== undefined &&
        !!user.isAdmin !== current.isAdmin
      ) {
        this.logger.warn(
          `Administrator ${administratorId} ${user.isAdmin ? "granted" : "revoked"} administrator rights ${user.isAdmin ? "to" : "of"} user ${id}`,
        );
      }

      if (reverifyOnEmailChange) {
        await this.emailVerificationService.issueAndSend(updated);
      }

      return updated;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code == "P2002") {
          throw new BadRequestException(createUserUniqueConflictResponse(e));
        }
      }
      throw e;
    }
  }

  async delete(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { shares: true },
    });
    if (!user) throw new BadRequestException("User not found");

    const deleted = await this.prisma.$transaction(async (tx) => {
      if (user.isAdmin) await this.assertAnotherAdministrator(tx, id);
      return tx.user.delete({ where: { id } });
    });

    await Promise.all(
      user.shares.map((share) =>
        this.fileService.deleteAllFiles(share.id, share.storageProvider),
      ),
    );
    return deleted;
  }

  /**
   * Taking rights away from an administrator, or deleting one, always leaves
   * another. The lock serialises such changes across every replica.
   */
  private async assertAnotherAdministrator(
    tx: Prisma.TransactionClient,
    userId: string,
  ) {
    await takeWriteLock(tx);
    const others = await tx.user.count({
      where: { isAdmin: true, id: { not: userId } },
    });
    if (others === 0) {
      throw new BadRequestException("Cannot remove the last administrator");
    }
  }

  // ─── E2E Encryption Key Management ──────────────────────────────

  async setEncryptionKeyHash(
    userId: string,
    keyHash: string,
    options: { explicitE2ESetup?: boolean } = {},
  ) {
    const data = {
      encryptionKeyHash: keyHash,
      e2eAutoGenerationDisabledAt: null,
    };

    if (options.explicitE2ESetup) {
      return this.prisma.user.update({ where: { id: userId }, data });
    }

    // First-use generation is compare-and-set: a concurrent tab must never
    // overwrite a key that was registered after it loaded the user profile.
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: userId,
        encryptionKeyHash: null,
        e2eAutoGenerationDisabledAt: null,
      },
      data,
    });
    if (count !== 1) {
      throw new ConflictException(
        "E2E key state changed. Reload before configuring encryption.",
      );
    }
    return data;
  }

  async removeEncryptionKeyHash(userId: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        encryptionKeyHash: null,
        e2eAutoGenerationDisabledAt: new Date(),
      },
    });
  }

  async revokeEncryptionKeyMaterial(userId: string) {
    const revokedAt = new Date();
    return this.prisma.$transaction(async (tx) => {
      await tx.wrappedKey.deleteMany({ where: { userId } });
      await tx.teamMember.updateMany({
        where: { userId, wrappedTeamKey: { not: null } },
        data: {
          wrappedTeamKey: null,
          teamKeyVersion: 0,
          teamKeyUpdatedAt: null,
        },
      });
      await tx.teamKeyRotation.updateMany({
        where: {
          startedById: userId,
          status: { in: ["PREPARING", "REENCRYPTING", "PAUSED"] },
        },
        data: {
          status: "CANCELLED",
          completedAt: revokedAt,
          errorMessage: "Abandoned: the initiator revoked their personal key",
        },
      });
      return tx.user.update({
        where: { id: userId },
        data: {
          encryptionKeyHash: null,
          e2eAutoGenerationDisabledAt: revokedAt,
        },
      });
    });
  }

  // ─── Passkey Wrapped Keys (multi-device sync) ─────────────────

  async setWrappedKey(
    userId: string,
    data: { credentialId: string; wrappedKey: string; salt: string },
  ) {
    return this.prisma.wrappedKey.upsert({
      where: {
        userId_credentialId: { userId, credentialId: data.credentialId },
      },
      update: { wrappedKey: data.wrappedKey, salt: data.salt },
      create: { userId, ...data },
    });
  }

  async listWrappedKeys(userId: string) {
    return this.prisma.wrappedKey.findMany({
      where: { userId },
      select: { credentialId: true, wrappedKey: true, salt: true },
    });
  }

  async removeWrappedKey(userId: string, credentialId: string) {
    return this.prisma.wrappedKey.deleteMany({
      where: { userId, credentialId },
    });
  }

  async removeAllWrappedKeys(userId: string) {
    return this.prisma.wrappedKey.deleteMany({
      where: { userId },
    });
  }

  /** Remove Team key material sealed under a revoked personal key. */
  async removeTeamKeyMaterial(userId: string) {
    await this.prisma.teamMember.updateMany({
      where: { userId, wrappedTeamKey: { not: null } },
      data: {
        wrappedTeamKey: null,
        teamKeyVersion: 0,
        teamKeyUpdatedAt: null,
      },
    });
    await this.prisma.teamKeyRotation.updateMany({
      where: {
        startedById: userId,
        status: { in: ["PREPARING", "REENCRYPTING", "PAUSED"] },
      },
      data: {
        status: "CANCELLED",
        completedAt: new Date(),
        errorMessage: "Abandoned: the initiator revoked their personal key",
      },
    });
  }

  async verifyEncryptionKeyHash(
    userId: string,
    keyHash: string,
  ): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user?.encryptionKeyHash) return false;
    const storedHash = Buffer.from(user.encryptionKeyHash, "hex");
    const submittedHash = Buffer.from(keyHash, "hex");
    const match =
      storedHash.length === 32 &&
      submittedHash.length === storedHash.length &&
      crypto.timingSafeEqual(storedHash, submittedHash);
    if (!match) {
      this.logger.debug(`[E2E verify] hash mismatch for user ${userId}`);
    }
    return match;
  }

  async findOrCreateFromLDAP(
    providedCredentials: AuthSignInDTO,
    ldapEntry: Entry,
  ) {
    const fieldNameMemberOf = this.configService.get("ldap.fieldNameMemberOf");
    const fieldNameEmail = this.configService.get("ldap.fieldNameEmail");

    let isAdmin = false;
    if (fieldNameMemberOf in ldapEntry) {
      const adminGroup = this.configService.get("ldap.adminGroups");
      const entryGroups = Array.isArray(ldapEntry[fieldNameMemberOf])
        ? ldapEntry[fieldNameMemberOf]
        : [ldapEntry[fieldNameMemberOf]];
      isAdmin = entryGroups.includes(adminGroup) ?? false;
    } else {
      this.logger.warn(
        `Trying to create/update a ldap user but the member field ${fieldNameMemberOf} is not present.`,
      );
    }

    let userEmail: string | null = null;
    if (fieldNameEmail in ldapEntry) {
      const value = Array.isArray(ldapEntry[fieldNameEmail])
        ? ldapEntry[fieldNameEmail][0]
        : ldapEntry[fieldNameEmail];
      if (value) {
        userEmail = value.toString();
      }
    } else {
      this.logger.warn(
        `Trying to create/update a ldap user but the email field ${fieldNameEmail} is not present.`,
      );
    }

    if (providedCredentials.email) {
      /* if LDAP does not provides an users email address, take the user provided email address instead */
      userEmail = providedCredentials.email;
    }

    const randomId = crypto.randomUUID();
    const placeholderUsername = `ldap_user_${randomId}`;
    const placeholderEMail = `${randomId}@ldap.local`;

    try {
      const user = await this.prisma.user.upsert({
        create: {
          username: providedCredentials.username ?? placeholderUsername,
          email: userEmail ?? placeholderEMail,
          password: await argon.hash(crypto.randomUUID()),

          isAdmin,
          ldapDN: ldapEntry.dn,
          emailVerificationRequiredAt: new Date(),
          emailVerifiedAt: new Date(),
        },
        update: {
          isAdmin,
          ldapDN: ldapEntry.dn,
        },
        where: {
          ldapDN: ldapEntry.dn,
        },
      });

      if (user.username === placeholderUsername) {
        /* Give the user a human readable name if the user has been created with a placeholder username */
        await this.prisma.user
          .update({
            where: {
              id: user.id,
            },
            data: {
              username: `user_${user.id}`,
            },
          })
          .then((newUser) => {
            user.username = newUser.username;
          })
          .catch(() => {
            this.logger.warn(
              `Failed to update user ${user.id} placeholder username`,
            );
          });
      }

      if (userEmail && userEmail !== user.email) {
        /* Sync users email if it has changed */
        await this.prisma.user
          .update({
            where: {
              id: user.id,
            },
            data: {
              email: userEmail,
            },
          })
          .then((newUser) => {
            this.logger.log(`Updated user ${user.id} email from LDAP`);
            user.email = newUser.email;
          })
          .catch(() => {
            this.logger.error(
              `Failed to update user ${user.id} email from LDAP`,
            );
          });
      }

      return user;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code == "P2002") {
          throw new BadRequestException(createUserUniqueConflictResponse(e));
        }
      }
    }
  }

  /**
   * Auto-create a team for users created by an instance admin.
   */
  private async autoCreateTeamForUser(
    userId: string,
    username: string,
    email: string,
    client: Pick<Prisma.TransactionClient, "team"> = this.prisma,
  ): Promise<void> {
    // Check if user already has a team as owner
    const existingTeam = await client.team.findFirst({
      where: { ownerId: userId },
    });
    if (existingTeam) {
      if (!existingTeam.isActive) {
        await client.team.update({
          where: { id: existingTeam.id },
          data: { isActive: true },
        });
      }
      return;
    }

    const maxMembers = parseInt(process.env.TEAM_MAX_MEMBERS || "0", 10);
    const maxShareSize = BigInt(
      process.env.TEAM_MAX_SHARE_SIZE || "0", // 0 = no limit
    );
    const totalStorage = BigInt(
      process.env.TEAM_TOTAL_STORAGE_BYTES || "0", // 0 = no limit
    );

    // Generate slug from username
    const baseSlug = (username || email.split("@")[0])
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    let slug = `${baseSlug}-team`;

    let attempt = 0;
    while (await client.team.findUnique({ where: { slug } })) {
      attempt++;
      slug = `${baseSlug}-team-${attempt}`;
    }

    await client.team.create({
      data: {
        name: `Team of ${username || email.split("@")[0]}`,
        slug,
        ownerId: userId,
        maxMembers,
        maxShareSize,
        totalStorageLimit: totalStorage,
        members: {
          create: {
            userId,
            role: "OWNER",
            isActive: true,
          },
        },
      },
    });

    this.logger.log(`Auto-created team for user ${userId}`);
  }
}
