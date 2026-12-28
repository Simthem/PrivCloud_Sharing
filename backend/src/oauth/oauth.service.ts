import { findUserIdByEmail } from "src/prisma/sealed-columns";
import { loadConfigKey } from "src/config/config-encryption";
import { BadRequestException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { EmailService } from "src/email/email.service";
import {
  forwardRef,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
} from "@nestjs/common";
import {
  openAccountSecret,
  sealAccountSecret,
  verifiedEmailFold,
} from "../config/account-secrets";
import { OAuthUser, User } from "@prisma/client";
import { nanoid } from "nanoid";
import { AuthService } from "../auth/auth.service";
import { EmailVerificationService } from "../emailVerification/emailVerification.service";
import { ConfigService } from "../config/config.service";
import { PrismaService } from "../prisma/prisma.service";
import { OAuthSignInDto } from "./dto/oauthSignIn.dto";
import { ErrorPageException } from "./exceptions/errorPage.exception";
import { OAuthProvider } from "./provider/oauthProvider.interface";
import { StepUpService } from "../auth/stepUp.service";
import { MAILED_LINK_SCOPE } from "src/auth/sessionRevocation.util";
import { provenAccountEmail } from "src/signing/signing-identity.util";

const OAUTH_LINK_AUDIENCE = "oauth-link";
const MAILED_LINK_TTL_MS = 30 * 60 * 1000;
const mailedLinkScope = (provider: string) => `${MAILED_LINK_SCOPE}${provider}`;

@Injectable()
export class OAuthService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    @Inject(forwardRef(() => AuthService)) private auth: AuthService,
    @Inject("OAUTH_PLATFORMS") private platforms: string[],
    @Inject("OAUTH_PROVIDERS")
    private oAuthProviders: Record<string, OAuthProvider<unknown>>,
    private jwtService: JwtService,
    private email: EmailService,
    private emailVerification: EmailVerificationService,
    private stepUp: StepUpService,
  ) {}
  private readonly logger = new Logger(OAuthService.name);

  available(): string[] {
    return this.platforms.filter((platform) =>
      this.config.getOAuth(platform, "enabled"),
    );
  }

  availableProviders(): Record<string, OAuthProvider<unknown>> {
    return Object.fromEntries(
      Object.entries(this.oAuthProviders).filter(([providerName]) =>
        this.config.getOAuth(providerName, "enabled"),
      ),
    );
  }

  /** The account, when it is an administrator's. */
  findAdministrator(userId: string) {
    return this.prisma.user.findFirst({ where: { id: userId, isAdmin: true } });
  }

  async status(user: User) {
    const oauthUsers = await this.prisma.oAuthUser.findMany({
      select: {
        provider: true,
        providerUsername: true,
        userId: true,
      },
      where: {
        userId: user.id,
      },
    });
    return Object.fromEntries(
      oauthUsers.map((u) => [
        u.provider,
        {
          provider: u.provider,
          providerUsername: openAccountSecret(
            user.id,
            "providerUsername",
            u.providerUsername,
          ),
        },
      ]),
    );
  }

  async signIn(user: OAuthSignInDto, ip: string) {
    const oauthUser = await this.prisma.oAuthUser.findFirst({
      where: {
        provider: user.provider,
        providerUserId: user.providerId,
      },
    });
    if (oauthUser) {
      await this.rememberVerifiedEmail(oauthUser, user.email);
      await this.updateIsAdmin(oauthUser.userId, user.isAdmin);
      const updatedUser = await this.prisma.user.findFirst({
        where: {
          id: oauthUser.userId,
        },
      });
      this.logger.log(`Successful OAuth login for user ${oauthUser.userId}`);
      return this.auth.generateToken(updatedUser, { idToken: user.idToken });
    }

    const owner = await this.findAccountByAddress(
      user.email ?? user.unverifiedEmail,
    );
    if (owner) return this.linkToExistingAccount(owner, user);

    return this.signUp(user, ip);
  }

  async link(
    userId: string,
    provider: string,
    providerUserId: string,
    providerUsername: string,
    verifiedEmail?: string,
  ) {
    const oauthUser = await this.prisma.oAuthUser.findFirst({
      where: {
        provider,
        providerUserId,
      },
    });
    if (oauthUser) {
      throw new ErrorPageException("already_linked", "/", [
        `provider_${provider}`,
      ]);
    }

    await this.prisma.oAuthUser.create({
      data: {
        userId,
        provider,
        providerUsername: sealAccountSecret(
          userId,
          "providerUsername",
          providerUsername,
        ),
        verifiedEmail: this.storedEmail(userId, verifiedEmail),
        verifiedEmailFold: this.foldOf(verifiedEmail),
        providerUserId,
      },
    });
  }

  private storedEmail(userId: string, email?: string) {
    return email
      ? sealAccountSecret(userId, "verifiedEmail", email.toLowerCase())
      : null;
  }

  private foldOf(email?: string | null) {
    return email ? verifiedEmailFold(email) : null;
  }

  private async rememberVerifiedEmail(link: OAuthUser, email?: string) {
    const known =
      link.verifiedEmail &&
      openAccountSecret(link.userId, "verifiedEmail", link.verifiedEmail);
    if (
      (known ?? undefined) === email?.toLowerCase() &&
      link.verifiedEmailFold === this.foldOf(email)
    ) {
      return;
    }
    await this.prisma.oAuthUser.update({
      where: { id: link.id },
      data: {
        verifiedEmail: this.storedEmail(link.userId, email),
        verifiedEmailFold: this.foldOf(email),
      },
    });
  }

  onModuleInit() {
    void Promise.all([
      this.recoverVerifiedEmails(),
      this.refreshVerifiedEmailFolds(),
    ]).catch(() =>
      this.logger.warn("Linked provider addresses could not be indexed"),
    );
  }

  /**
   * Links made before the address was recorded get it from the ID token their
   * provider issued at the account's last sign-in, kept with its session.
   */
  async recoverVerifiedEmails() {
    const links = await this.prisma.oAuthUser.findMany({
      where: { verifiedEmail: null },
      select: { id: true, userId: true, provider: true, providerUserId: true },
    });
    for (const link of links) {
      const sessions = await this.prisma.refreshToken.findMany({
        where: { userId: link.userId, oauthIDToken: { not: null } },
        select: { userId: true, oauthIDToken: true },
        orderBy: { createdAt: "desc" },
      });
      let email: string | undefined;
      for (const { oauthIDToken } of sessions) {
        email = await vouchedEmail(
          link,
          oauthIDToken,
          this.oAuthProviders[link.provider],
        );
        if (email) break;
      }
      if (!email) continue;
      await this.prisma.oAuthUser.updateMany({
        where: { id: link.id, verifiedEmail: null },
        data: {
          verifiedEmail: this.storedEmail(link.userId, email),
          verifiedEmailFold: this.foldOf(email),
        },
      });
    }
  }

  /** Rows written by an older image have no lookup form, or a stale one. */
  async refreshVerifiedEmailFolds() {
    let after: string | undefined;
    for (;;) {
      const links = await this.prisma.oAuthUser.findMany({
        where: {
          verifiedEmail: { not: null },
          ...(after ? { id: { gt: after } } : {}),
        },
        select: {
          id: true,
          userId: true,
          verifiedEmail: true,
          verifiedEmailFold: true,
        },
        orderBy: { id: "asc" },
        take: 500,
      });
      if (links.length === 0) return;
      for (const link of links) {
        const fold = this.foldOf(link.verifiedEmail);
        if (fold === link.verifiedEmailFold) continue;
        await this.prisma.oAuthUser.updateMany({
          where: { id: link.id, verifiedEmailFold: link.verifiedEmailFold },
          data: { verifiedEmailFold: fold },
        });
      }
      after = links[links.length - 1].id;
    }
  }

  /** Whether this account has this provider linked (to that identity). */
  async isLinked(userId: string, provider: string, providerUserId?: string) {
    const count = await this.prisma.oAuthUser.count({
      where: {
        userId,
        provider,
        ...(providerUserId !== undefined && { providerUserId }),
      },
    });
    return count > 0;
  }

  async disconnectProvider(user: User, provider: string) {
    const oauthUser = await this.prisma.oAuthUser.findFirst({
      where: {
        userId: user.id,
        provider,
      },
    });
    if (oauthUser) {
      // Proofs and mailed confirmations issued for this provider die with it.
      await this.prisma.$transaction([
        this.prisma.oAuthUser.delete({ where: { id: oauthUser.id } }),
        this.prisma.oAuthReauthToken.deleteMany({
          where: { userId: user.id, provider },
        }),
        this.prisma.stepUpGrant.deleteMany({
          where: {
            userId: user.id,
            scope: {
              in: [mailedLinkScope(provider), `oauth.link:${provider}`],
            },
          },
        }),
      ]);
    } else {
      throw new ErrorPageException("not_linked", "/", [provider]);
    }
  }

  private async getAvailableUsername(preferredUsername: string) {
    // Only keep letters, numbers, dots, and underscores. Truncate to 20 characters.
    const clean = (value: string) =>
      value
        .replace(/[^a-zA-Z0-9._]/g, "")
        .substring(0, 20)
        .replace(/^[._]+|[._]+$/g, "");
    const localPart = clean(preferredUsername.split("@")[0]);
    let username = localPart.length >= 3 ? localPart : clean(preferredUsername);
    while (true) {
      const user = await this.prisma.user.findFirst({
        where: {
          username: username,
        },
      });
      if (user) {
        username = username + "_" + nanoid(10).replaceAll("-", "");
      } else {
        return username;
      }
    }
  }

  /** The account already using this address, as its own or through a link. */
  private async findAccountByAddress(address?: string) {
    if (!address) return null;
    const id = await findUserIdByEmail(this.prisma, address, loadConfigKey());
    const account = id
      ? await this.prisma.user.findFirst({ where: { id } })
      : null;
    if (account) return { account, throughLink: false };

    const links = await this.prisma.oAuthUser.findMany({
      where: { verifiedEmailFold: this.foldOf(address) },
      include: { user: true },
    });
    const match = links.find(
      (link) =>
        link.verifiedEmail &&
        openAccountSecret(
          link.userId,
          "verifiedEmail",
          link.verifiedEmail,
        ).toLowerCase() === address.toLowerCase(),
    );
    return match ? { account: match.user, throughLink: true } : null;
  }

  /**
   * Joins a provider identity to the account holding its address: at once
   * when the provider vouches for the mailbox the account currently proves,
   * after a confirmation mailed to that address otherwise. An address only
   * known from another link may no longer belong to the account holder.
   * Administrators and 2FA accounts keep their own confirmation from the
   * account page.
   */
  private async linkToExistingAccount(
    { account, throughLink }: { account: User; throughLink: boolean },
    user: OAuthSignInDto,
  ) {
    const refused = new ErrorPageException("account_exists", "/auth/signIn", [
      `provider_${user.provider}`,
    ]);
    if (account.isAdmin || account.totpVerified) throw refused;

    if (
      user.email &&
      !user.emailDomainOnly &&
      !throughLink &&
      // The no-SMTP exemption marks an address verified without proof.
      (await provenAccountEmail(this.prisma, account.id))?.toLowerCase() ===
        account.email.toLowerCase()
    ) {
      await this.link(
        account.id,
        user.provider,
        user.providerId.toString(),
        user.providerUsername,
        user.email,
      );
      this.logger.log(`Linked ${user.provider} to user ${account.id}`);
      return this.auth.generateToken(account, { idToken: user.idToken });
    }

    if (!this.config.get("smtp.enabled")) throw refused;
    await this.mailLinkConfirmation(account, user);
    throw new ErrorPageException("link_email_sent", "/auth/signIn", [
      `provider_${user.provider}`,
    ]);
  }

  private async mailLinkConfirmation(account: User, user: OAuthSignInDto) {
    const grant = await this.stepUp.handOver(
      account.id,
      mailedLinkScope(user.provider),
      MAILED_LINK_TTL_MS,
    );
    const token = this.jwtService.sign(
      {
        sub: account.id,
        provider: user.provider,
        providerUserId: user.providerId.toString(),
        providerUsername: user.providerUsername,
        mailbox: this.foldOf(account.email),
        grant,
      },
      {
        audience: OAUTH_LINK_AUDIENCE,
        expiresIn: MAILED_LINK_TTL_MS / 1000,
        secret: this.config.get("internal.jwtSecret"),
      },
    );
    await this.email.sendOAuthLinkEmail(account.email, user.provider, token);
  }

  async confirmMailedLink(token: string) {
    let claims: {
      sub: string;
      provider: string;
      providerUserId: string;
      providerUsername: string;
      mailbox?: string;
      grant?: string;
    };
    const invalid = new BadRequestException(
      "This confirmation link is not valid",
    );
    try {
      claims = this.jwtService.verify(token, {
        audience: OAUTH_LINK_AUDIENCE,
        secret: this.config.get("internal.jwtSecret"),
      });
    } catch {
      throw invalid;
    }
    if (await this.isLinked(claims.sub, claims.provider, claims.providerUserId))
      return;
    // Single use, and void once the provider is unlinked.
    const owner = await this.stepUp.redeem(
      mailedLinkScope(claims.provider),
      claims.grant,
    );
    if (owner !== claims.sub) throw invalid;
    // The account may have changed since the mail was sent.
    const account = await this.prisma.user.findUnique({
      where: { id: owner },
    });
    if (
      !account ||
      account.isAdmin ||
      account.totpVerified ||
      claims.mailbox !== this.foldOf(account.email)
    ) {
      throw invalid;
    }
    await this.link(
      claims.sub,
      claims.provider,
      claims.providerUserId,
      claims.providerUsername,
    );
  }

  private async signUp(user: OAuthSignInDto, ip: string) {
    // register
    if (!this.config.get("oauth.allowRegistration")) {
      throw new ErrorPageException("no_user", "/auth/signIn", [
        `provider_${user.provider}`,
      ]);
    }

    const email = user.email ?? user.unverifiedEmail;
    if (!email) {
      throw new ErrorPageException("no_email", "/auth/signIn", [
        `provider_${user.provider}`,
      ]);
    }

    const result = await this.auth.signUp(
      {
        email,
        username: await this.getAvailableUsername(user.providerUsername),
        password: null,
      },
      ip,
      // Only a role the provider grants makes an administrator, never being
      // the first account of a fresh instance.
      user.isAdmin ?? false,
      Boolean(user.email),
      !user.email,
    );

    await this.prisma.oAuthUser.create({
      data: {
        provider: user.provider,
        providerUserId: user.providerId.toString(),
        providerUsername: sealAccountSecret(
          result.user.id,
          "providerUsername",
          user.providerUsername,
        ),
        verifiedEmail: this.storedEmail(result.user.id, user.email),
        verifiedEmailFold: this.foldOf(user.email),
        userId: result.user.id,
      },
    });

    if (!user.email) {
      await this.emailVerification
        .inviteWithoutDeadline(result.user.id)
        .catch(() =>
          this.logger.warn("Could not send a verification link at sign-up"),
        );
    }

    return result;
  }

  private async updateIsAdmin(userId: string, isAdmin?: boolean) {
    if (isAdmin === undefined) return;
    await this.prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        isAdmin,
      },
    });
  }
}

/** Recover only through the provider's cryptographic verification. */
export async function vouchedEmail(
  link: { provider: string; providerUserId: string },
  stored: string | null,
  provider?: Pick<OAuthProvider<unknown>, "recoverVerifiedEmail">,
): Promise<string | undefined> {
  if (
    !stored?.startsWith(`${link.provider}:`) ||
    !provider?.recoverVerifiedEmail
  ) {
    return undefined;
  }
  try {
    return await provider.recoverVerifiedEmail(
      stored.slice(link.provider.length + 1),
      link.providerUserId,
    );
  } catch {
    return undefined;
  }
}
