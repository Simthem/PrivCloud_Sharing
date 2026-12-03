import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  OnApplicationBootstrap,
  Optional,
} from "@nestjs/common";
import { User } from "@prisma/client";
import moment from "moment";
import * as nodemailer from "nodemailer";
import { ConfigService } from "src/config/config.service";
import {
  localizedSubject,
  localizedText,
  MailLanguage,
  mailLanguageOf,
} from "./mailLanguage.util";
import { PrismaService } from "src/prisma/prisma.service";
import {
  SMTP_CA_FILE_ENV,
  smtpCertificateAuthorities,
  smtpFailureReason,
  smtpTransportSecurity,
  smtpUnverifiedCertificatesWithCredentials,
} from "./smtp-security.util";
import { findUserIdByEmail } from "src/prisma/sealed-columns";
import { loadConfigKey } from "src/config/config-encryption";

function downloadMailName(
  name: string | null,
  encrypted: boolean,
  language: MailLanguage,
) {
  if (encrypted)
    return language === "en" ? "Encrypted share" : "Partage chiffré";
  return name || (language === "en" ? "Untitled" : "Sans titre");
}

export function buildEmailVerificationMessage(
  appName: string,
  verificationUrl: string,
): string {
  return [
    `Welcome to ${appName}.`,
    "",
    "Verify your email address using this secure link:",
    verificationUrl,
    "",
    "The link expires in 24 hours. You can request a new one without extending the account deadline.",
    "Access is blocked after 5 days without verification and the account is deleted after 14 days.",
    "",
    "Bienvenue. Vérifiez votre adresse e-mail avec le lien ci-dessus.",
    "Sans validation, l'accès sera bloqué après 5 jours et le compte supprimé après 14 jours.",
  ].join("\n");
}

// "signing": the main SMTP account (smtp.*), electronic signature mails.
// "general": every other mail, from the second account (smtp.general*) once
// its address is set, from the main account otherwise.
export type MailSender = "general" | "signing";

const PROVIDER_LABELS: Record<string, string> = {
  github: "GitHub",
  google: "Google",
  microsoft: "Microsoft",
};

type EmailTemplate =
  | "oauthLink"
  | "shareRecipients"
  | "reverseShare"
  | "resetPassword"
  | "invite"
  | "downloadNotification"
  | "downloadDigest"
  | "downloadWeekly"
  | "teamShareNotification";

// Language of each template's default text, its translation is the other one.
const TEMPLATE_LANGUAGE: Record<EmailTemplate, MailLanguage> = {
  oauthLink: "en",
  shareRecipients: "en",
  reverseShare: "en",
  resetPassword: "en",
  invite: "en",
  downloadNotification: "fr",
  downloadDigest: "fr",
  downloadWeekly: "fr",
  teamShareNotification: "fr",
};

@Injectable()
export class EmailService implements OnApplicationBootstrap {
  constructor(
    private config: ConfigService,
    @Optional() private prisma?: PrismaService,
  ) {}
  private readonly logger = new Logger(EmailService.name);

  private senderSettings(sender: MailSender) {
    const main = {
      email: this.config.get("smtp.email"),
      host: this.config.get("smtp.host"),
      port: Number(this.config.get("smtp.port")),
      username: this.config.get("smtp.username"),
      password: this.config.get("smtp.password"),
    };
    const generalEmail = this.config.get("smtp.generalEmail")?.trim();
    if (sender === "signing" || !generalEmail) return main;
    // Empty host, port or username: the main account's, so a second mailbox
    // on the same server only needs its address and credentials.
    const generalHost = this.config.get("smtp.generalHost")?.trim();
    const generalPort = Number(this.config.get("smtp.generalPort"));
    const generalUsername = this.config.get("smtp.generalUsername")?.trim();
    return {
      email: generalEmail,
      host: generalHost || main.host,
      port: generalPort > 0 ? generalPort : main.port,
      username: generalUsername || main.username,
      password: generalUsername
        ? this.config.get("smtp.generalPassword")
        : main.password,
    };
  }

  getTransporter(sender: MailSender = "general") {
    if (!this.config.get("smtp.enabled"))
      throw new InternalServerErrorException("SMTP is disabled");

    const { host, port, username, password } = this.senderSettings(sender);
    const authenticated = Boolean(username || password);
    let ca: string[] | undefined;
    try {
      ca = smtpCertificateAuthorities();
    } catch {
      this.logger.error(
        `${SMTP_CA_FILE_ENV} does not hold a readable certificate`,
      );
      throw new InternalServerErrorException("SMTP configuration error");
    }

    return nodemailer.createTransport({
      host,
      port,
      ...smtpTransportSecurity(port, authenticated),
      // Keep delivery below the outbox claim lease so another replica cannot
      // retry a message while this SMTP attempt is still hanging.
      connectionTimeout: 30_000,
      greetingTimeout: 30_000,
      socketTimeout: 120_000,
      auth: authenticated ? { user: username, pass: password } : undefined,
      tls: {
        // Never relaxed for an authenticated transport.
        rejectUnauthorized:
          authenticated ||
          !this.config.get("smtp.allowUnauthorizedCertificates"),
        ...(ca ? { ca } : {}),
      },
    });
  }

  onApplicationBootstrap() {
    const read = (key: string) => this.config.get(key as never);
    if (read("smtp.enabled") && smtpUnverifiedCertificatesWithCredentials(read))
      this.logger.warn(
        "SMTP credentials are configured: the unverified certificates option is ignored and certificates are verified",
      );
    try {
      smtpCertificateAuthorities();
    } catch {
      this.logger.error(
        `${SMTP_CA_FILE_ENV} does not hold a readable certificate`,
      );
    }
  }

  private emailSubject(
    template: EmailTemplate,
    language?: MailLanguage | null,
  ) {
    const subject = this.config.get(`email.${template}Subject`);
    const translation = this.config
      .get(`email.${template}SubjectTranslation`)
      ?.trim();
    const main = TEMPLATE_LANGUAGE[template];
    if (!translation || language === main) return subject;
    return language ? translation : `${subject} / ${translation}`;
  }

  private emailMessage(
    template: EmailTemplate,
    language?: MailLanguage | null,
    render: (message: string, language: MailLanguage) => string = (message) =>
      message,
  ) {
    const message = this.config.get(`email.${template}Message`);
    const translation = this.config
      .get(`email.${template}MessageTranslation`)
      ?.trim();
    const main = TEMPLATE_LANGUAGE[template];
    const other = main === "fr" ? "en" : "fr";
    if (!translation || language === main) return render(message, main);
    if (language) return render(translation, other);
    return `${render(message, main)}\n\n---\n\n${render(translation, other)}`;
  }

  /** The language an account last used on the site, unknown otherwise. */
  async recipientLanguage(email: string): Promise<MailLanguage | null> {
    if (!this.prisma || !email) return null;
    try {
      const id = await findUserIdByEmail(this.prisma, email, loadConfigKey());
      const account = id
        ? await this.prisma.user.findUnique({
            where: { id },
            select: { language: true },
          })
        : null;
      return mailLanguageOf(account?.language);
    } catch {
      return null;
    }
  }

  async sendMail(
    email: string,
    subject: string,
    text: string,
    options: { messageId?: string; replyTo?: string; sender?: MailSender } = {},
  ) {
    const sender = options.sender ?? "general";
    const replyTo =
      options.replyTo ||
      this.config.get("email.replyToEmail")?.trim() ||
      undefined;
    const senderName =
      this.config.get("email.senderName")?.trim() ||
      this.config.get("general.appName");
    await this.getTransporter(sender)
      .sendMail({
        from: `"${senderName}" <${this.senderSettings(sender).email}>`,
        replyTo,
        to: email,
        subject,
        text,
        messageId: options.messageId,
      })
      .catch((error: Parameters<typeof smtpFailureReason>[0]) => {
        this.logger.error(`Email delivery failed: ${smtpFailureReason(error)}`);
        throw new InternalServerErrorException("Failed to send email");
      });
  }

  /** Security notice: a passkey can now sign in to this account. */
  async sendPasskeyAddedEmail(recipientEmail: string) {
    const appName = this.config.get("general.appName");
    const appUrl = this.config.get("general.appUrl");
    const language = await this.recipientLanguage(recipientEmail);
    await this.sendMail(
      recipientEmail,
      localizedSubject(
        language,
        `Nouvelle passkey sur votre compte - ${appName}`,
        `New passkey on your account - ${appName}`,
      ),
      localizedText(
        language,
        `Bonjour,\n\n` +
          `Une passkey vient d'être ajoutée à votre compte ${appName}. Elle permet de vous connecter sans mot de passe ni code de double authentification.\n\n` +
          `Si ce n'est pas vous, supprimez-la dès maintenant depuis les paramètres de votre compte, puis changez votre mot de passe :\n${appUrl}/account#passkeys`,
        `Hello,\n\n` +
          `A passkey was just added to your ${appName} account. It signs you in without a password or two-factor code.\n\n` +
          `If this was not you, remove it now from your account settings, then change your password:\n${appUrl}/account#passkeys`,
      ),
    );
  }

  /** Electronic signature mails, always from the main SMTP account. */
  sendSigningMail(email: string, subject: string, text: string) {
    return this.sendMail(email, subject, text, { sender: "signing" });
  }

  async sendMailToShareRecipients(
    recipientEmail: string,
    shareId: string,
    creator?: User,
    shareName?: string,
    description?: string,
    expiration?: Date,
    e2eKeyFragment?: string,
  ) {
    const language = await this.recipientLanguage(recipientEmail);
    if (!this.config.get("email.enableShareEmailRecipients"))
      throw new InternalServerErrorException("Email service disabled");

    const baseUrl = `${this.config.get("general.appUrl")}/s/${shareId}`;
    const shareUrl = e2eKeyFragment
      ? `${baseUrl}#key=${e2eKeyFragment}`
      : baseUrl;

    await this.sendMail(
      recipientEmail,
      this.emailSubject("shareRecipients", language),
      this.emailMessage("shareRecipients", language)
        .replaceAll("\\n", "\n")
        .replaceAll("{creator}", creator?.username ?? "Someone")
        .replaceAll("{creatorEmail}", creator?.email ?? "")
        .replaceAll("{shareUrl}", shareUrl)
        .replaceAll("{name}", shareName ?? "")
        .replaceAll("{desc}", description ?? "No description")
        .replaceAll(
          "{expires}",
          moment(expiration).unix() != 0
            ? moment(expiration).format("DD.MM.YYYY HH:mm")
            : "never",
        ),
    );
  }

  // Never carries a key: the reverse share owner opens the share signed in,
  // and the share page unwraps K_rs with their master key.
  async sendMailToReverseShareCreator(recipientEmail: string, shareId: string) {
    const language = await this.recipientLanguage(recipientEmail);
    const shareUrl = `${this.config.get("general.appUrl")}/s/${shareId}`;

    await this.sendMail(
      recipientEmail,
      this.emailSubject("reverseShare", language),
      this.emailMessage("reverseShare", language)
        .replaceAll("\\n", "\n")
        .replaceAll("{shareUrl}", shareUrl),
    );
  }

  async sendOAuthLinkEmail(
    recipientEmail: string,
    provider: string,
    token: string,
  ) {
    const language = await this.recipientLanguage(recipientEmail);
    const url = `${this.config.get(
      "general.appUrl",
    )}/auth/confirm-link#token=${token}`;

    await this.sendMail(
      recipientEmail,
      this.emailSubject("oauthLink", language),
      this.emailMessage("oauthLink", language)
        .replaceAll("\\n", "\n")
        .replaceAll("{provider}", PROVIDER_LABELS[provider] ?? provider)
        .replaceAll("{url}", url),
    );
  }

  async sendResetPasswordEmail(recipientEmail: string, token: string) {
    const language = await this.recipientLanguage(recipientEmail);
    const resetPasswordUrl = `${this.config.get(
      "general.appUrl",
    )}/auth/resetPassword/link#${token}`;

    await this.sendMail(
      recipientEmail,
      this.emailSubject("resetPassword", language),
      this.emailMessage("resetPassword", language)
        .replaceAll("\\n", "\n")
        .replaceAll("{url}", resetPasswordUrl),
    );
  }

  async sendEmailVerificationEmail(
    recipientEmail: string,
    token: string,
  ): Promise<void> {
    const message = this.buildEmailVerificationEmail(recipientEmail, token);
    await this.sendMail(message.recipient, message.subject, message.text);
  }

  buildEmailVerificationEmail(recipientEmail: string, token: string) {
    const appUrl = this.config.get("general.appUrl").replace(/\/$/, "");
    // Keep the secret in the fragment: browsers do not send it in HTTP request
    // lines or Referer headers. The verification page removes it immediately.
    const verificationUrl = `${appUrl}/auth/verify-email#token=${token}`;
    const appName = this.config.get("general.appName");

    return {
      recipient: recipientEmail,
      subject: `Verify your email address for ${appName}`,
      text: buildEmailVerificationMessage(appName, verificationUrl),
    };
  }

  async sendInviteEmail(recipientEmail: string, password: string) {
    const message = this.buildInviteEmail(recipientEmail, password);
    await this.sendMail(message.recipient, message.subject, message.text);
  }

  buildInviteEmail(recipientEmail: string, password: string) {
    const loginUrl = `${this.config.get("general.appUrl")}/auth/signIn`;

    return {
      recipient: recipientEmail,
      subject: this.emailSubject("invite"),
      text: this.emailMessage("invite")
        .replaceAll("{url}", loginUrl)
        .replaceAll("{password}", password)
        .replaceAll("{email}", recipientEmail),
    };
  }

  /** One test mail per configured account: signatures, then general. */
  async sendTestMail(recipientEmail: string) {
    const senders: MailSender[] = this.config.get("smtp.generalEmail")?.trim()
      ? ["signing", "general"]
      : ["signing"];
    const failures: string[] = [];
    for (const sender of senders) {
      const account = sender === "signing" ? "signature" : "general";
      try {
        await this.getTransporter(sender).sendMail({
          from: `"${this.config.get("general.appName")}" <${
            this.senderSettings(sender).email
          }>`,
          to: recipientEmail,
          subject: `Test email (${account} account)`,
          text: "This is a test email",
        });
      } catch (error) {
        const reason =
          error instanceof HttpException
            ? error.message
            : smtpFailureReason(
                error as Parameters<typeof smtpFailureReason>[0],
              );
        this.logger.error(
          `Test email delivery failed (${account} account): ${reason}`,
        );
        failures.push(`${account} account: ${reason}`);
      }
    }
    if (failures.length)
      throw new InternalServerErrorException(
        `Failed to send test email (${failures.join(", ")})`,
      );
  }

  async sendDownloadNotification(
    recipientEmail: string,
    shareName: string | null,
    date: string,
    shareUrl: string,
    encrypted: boolean,
  ) {
    const language = await this.recipientLanguage(recipientEmail);
    await this.sendMail(
      recipientEmail,
      this.emailSubject("downloadNotification", language),
      this.emailMessage("downloadNotification", language, (message, locale) =>
        message
          .replaceAll("\\n", "\n")
          .replaceAll(
            "{shareName}",
            downloadMailName(shareName, encrypted, locale),
          )
          .replaceAll("{date}", date)
          .replaceAll("{shareUrl}", shareUrl),
      ),
    );
  }

  async sendTeamShareNotificationEmail(recipientEmail: string) {
    const appUrl = this.config.get("general.appUrl");
    const language = await this.recipientLanguage(recipientEmail);
    const subject = this.emailSubject("teamShareNotification", language);

    // E2EE team shares are zero-knowledge: the email never exposes the sender
    // name or file name. Detailed metadata stays in the encrypted in-app feed.
    const body = this.emailMessage(
      "teamShareNotification",
      language,
      (message, locale) =>
        message
          .replaceAll("\\n", "\n")
          .replaceAll(
            "{sender}",
            locale === "en"
              ? "A member of your team"
              : "Un membre de votre équipe",
          )
          .replaceAll(
            "{fileName}",
            locale === "en"
              ? "a new encrypted file"
              : "un nouveau fichier chiffré",
          )
          .replaceAll(
            "{teamName}",
            locale === "en" ? "your team" : "votre équipe",
          )
          .replaceAll("{appUrl}", appUrl),
    );

    await this.sendMail(recipientEmail, subject, body);
  }

  async sendDownloadDigest(
    recipientEmail: string,
    entries: readonly {
      shareName: string | null;
      count: number;
      shareId: string;
      encrypted: boolean;
    }[],
    mode: "digest" | "weekly",
  ) {
    const template = mode === "weekly" ? "downloadWeekly" : "downloadDigest";
    const language = await this.recipientLanguage(recipientEmail);

    await this.sendMail(
      recipientEmail,
      this.emailSubject(template, language),
      this.emailMessage(template, language, (message, locale) => {
        const appUrl = this.config.get("general.appUrl");
        const digest = entries
          .map(({ shareName, count, shareId, encrypted }) => {
            const name = downloadMailName(shareName, encrypted, locale);
            const label = locale === "en" ? "download" : "téléchargement";
            return `- "${name}": ${count} ${label}${count === 1 ? "" : "s"} -- ${appUrl}/s/${shareId}`;
          })
          .join("\n");
        return message.replaceAll("\\n", "\n").replaceAll("{digest}", digest);
      }),
    );
  }
}
