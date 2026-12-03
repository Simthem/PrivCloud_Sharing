import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "src/config/config.service";
import { EmailService } from "src/email/email.service";
import { PrismaService } from "src/prisma/prisma.service";
import {
  auditEmailAnomalyLine,
  buildTeamAuditSummary,
  getScheduledAuditWindow,
  TeamAuditSummary,
} from "./team-audit.util";
import { isCreationUploadDuplicate } from "./team-activity-names.util";
import {
  localizedSubject,
  localizedText,
  MailLanguage,
  mailLanguageOf,
} from "src/email/mailLanguage.util";

@Injectable()
export class TeamAuditService {
  private readonly logger = new Logger(TeamAuditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}

  async dispatchScheduledReports(now = new Date()) {
    const teams = await this.prisma.team.findMany({
      where: { isActive: true, reportEnabled: true },
      select: { id: true, reportFrequency: true },
    });

    let sent = 0;
    for (const team of teams) {
      const window = getScheduledAuditWindow(team.reportFrequency, now);
      if (!window) continue;
      try {
        const report = await this.generateAndSend(
          team.id,
          team.reportFrequency,
          window.start,
          window.end,
        );
        if (report.status === "SENT") sent++;
      } catch {
        this.logger.error(`Team audit report failed for ${team.id}`);
      }
    }
    return { eligible: teams.length, sent };
  }

  async listReports(teamId: string, userId: string) {
    await this.assertTeamAdmin(teamId, userId);
    const reports = await this.prisma.teamAuditReport.findMany({
      where: { teamId },
      orderBy: { createdAt: "desc" },
      take: 24,
    });
    return reports.map((report) => ({
      ...report,
      summary: this.parseSummary(report.summary),
      recipientEmails: this.parseStringArray(report.recipientEmails),
    }));
  }

  async sendNow(teamId: string, userId: string) {
    await this.assertTeamAdmin(teamId, userId);
    const end = new Date();
    const start = new Date(end.getTime() - 7 * 86_400_000);
    return this.generateAndSend(teamId, "MANUAL", start, end);
  }

  private async generateAndSend(
    teamId: string,
    frequency: string,
    periodStart: Date,
    periodEnd: Date,
  ) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        members: {
          where: { isActive: true },
          include: {
            user: { select: { email: true, username: true, language: true } },
          },
        },
      },
    });
    if (!team) throw new NotFoundException("Team not found");

    const existing = await this.prisma.teamAuditReport.findUnique({
      where: {
        teamId_frequency_periodStart_periodEnd: {
          teamId,
          frequency,
          periodStart,
          periodEnd,
        },
      },
    });
    if (existing?.status === "SENT") return existing;

    const loggedEvents = await this.prisma.teamAccessLog.findMany({
      where: {
        teamId,
        createdAt: { gte: periodStart, lt: periodEnd },
      },
      select: {
        action: true,
        actorEmail: true,
        fileName: true,
        fileSize: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    // Uploads logged before the fix also appear once more, without a size:
    // count each upload once.
    const logs = loggedEvents.filter((log) => !isCreationUploadDuplicate(log));

    const keyHealth = team.members.reduce(
      (health, member) => {
        if (
          member.wrappedTeamKey &&
          member.teamKeyVersion === team.keyVersion
        ) {
          health.current++;
        } else if (member.teamKeyVersion > 0) {
          health.pending++;
        } else {
          health.missing++;
        }
        return health;
      },
      { current: 0, pending: 0, missing: 0 },
    );
    const summary = buildTeamAuditSummary(logs, keyHealth);
    const recipientLanguages = new Map<string, MailLanguage | null>();
    for (const member of team.members) {
      if (["OWNER", "ADMIN"].includes(member.role)) {
        recipientLanguages.set(
          member.user.email,
          mailLanguageOf(member.user.language),
        );
      }
    }
    const recipients = [...recipientLanguages.keys()];

    let report = await this.prisma.teamAuditReport.upsert({
      where: {
        teamId_frequency_periodStart_periodEnd: {
          teamId,
          frequency,
          periodStart,
          periodEnd,
        },
      },
      create: {
        teamId,
        frequency,
        periodStart,
        periodEnd,
        summary: JSON.stringify(summary),
        recipientEmails: JSON.stringify(recipients),
      },
      update: {
        summary: JSON.stringify(summary),
        recipientEmails: JSON.stringify(recipients),
        status: "GENERATED",
        error: null,
      },
    });

    if (recipients.length === 0) {
      return this.prisma.teamAuditReport.update({
        where: { id: report.id },
        data: { status: "FAILED", error: "No active Team administrator" },
      });
    }

    // The mail provider never sees the team name nor member addresses: the
    // email carries counters and points to the report in the Team space.
    const teamUrl = `${this.config.get("general.appUrl")}/team/${teamId}`;
    const failures: string[] = [];
    for (const recipient of recipients) {
      try {
        const language = recipientLanguages.get(recipient);
        await this.emailService.sendMail(
          recipient,
          localizedSubject(
            language,
            `Rapport d'audit ${this.frequencyLabel(frequency, "fr")} de votre équipe`,
            `Your team's ${this.frequencyLabel(frequency, "en")} audit report`,
          ),
          this.formatEmail(teamUrl, periodStart, periodEnd, summary, language),
        );
      } catch {
        failures.push("Email delivery failed");
      }
    }

    report = await this.prisma.teamAuditReport.update({
      where: { id: report.id },
      data:
        failures.length === 0
          ? { status: "SENT", sentAt: new Date(), error: null }
          : { status: "FAILED", error: failures.join(" | ").slice(0, 2000) },
    });
    return report;
  }

  private formatEmail(
    teamUrl: string,
    start: Date,
    end: Date,
    summary: TeamAuditSummary,
    language: MailLanguage | null | undefined,
  ) {
    const t = summary.totals;
    const k = summary.keyHealth;
    const anomalies = (language: "fr" | "en") =>
      summary.anomalies
        .map((a) => `- ${auditEmailAnomalyLine(a, language)}`)
        .join("\n");
    const fr = [
      "Rapport d'audit de votre équipe",
      `Période : ${start.toLocaleDateString("fr-FR")} - ${end.toLocaleDateString("fr-FR")}`,
      "",
      `Événements : ${t.events}`,
      `Uploads : ${t.uploads}`,
      `Téléchargements : ${t.downloads}`,
      `Partages E2E / liens invités : ${t.e2eShares}`,
      `Suppressions : ${t.deletions}`,
      `Changements de permissions : ${t.permissionChanges}`,
      `Invitations : ${t.invitations}`,
      `Membres ajoutés / retirés : ${t.membersAdded} / ${t.membersRemoved}`,
      `Rotations de clé : ${t.keyRotations}`,
      `Liens invités créés / révoqués : ${t.guestLinksCreated} / ${t.guestLinksRevoked}`,
      "",
      `Clés Team : ${k.current} à jour, ${k.pending} en attente, ${k.missing} manquante(s)`,
      "",
      summary.anomalies.length > 0
        ? `Points d'attention :\n${anomalies("fr")}`
        : "Aucune anomalie détectée selon les seuils automatiques.",
      "",
      `Détail dans l'espace d'équipe : ${teamUrl}`,
      "",
      "Ce rapport ne contient ni contenu de fichier ni clé de chiffrement.",
    ];
    const en = [
      "Your team's audit report",
      `Period: ${start.toLocaleDateString("en-GB")} - ${end.toLocaleDateString("en-GB")}`,
      "",
      `Events: ${t.events}`,
      `Uploads: ${t.uploads}`,
      `Downloads: ${t.downloads}`,
      `E2E shares / guest links: ${t.e2eShares}`,
      `Deletions: ${t.deletions}`,
      `Permission changes: ${t.permissionChanges}`,
      `Invitations: ${t.invitations}`,
      `Members added / removed: ${t.membersAdded} / ${t.membersRemoved}`,
      `Key rotations: ${t.keyRotations}`,
      `Guest links created / revoked: ${t.guestLinksCreated} / ${t.guestLinksRevoked}`,
      "",
      `Team keys: ${k.current} up to date, ${k.pending} pending, ${k.missing} missing`,
      "",
      summary.anomalies.length > 0
        ? `Points of attention:\n${anomalies("en")}`
        : "No anomaly detected by the automatic thresholds.",
      "",
      `Details in the team space: ${teamUrl}`,
      "",
      "This report contains neither file content nor encryption keys.",
    ];
    return localizedText(language, fr.join("\n"), en.join("\n"));
  }

  private frequencyLabel(frequency: string, language: "fr" | "en") {
    if (language === "en") {
      if (frequency === "MONTHLY") return "monthly";
      if (frequency === "WEEKLY") return "weekly";
      if (frequency === "DAILY") return "daily";
      return "on-demand";
    }
    if (frequency === "MONTHLY") return "mensuel";
    if (frequency === "WEEKLY") return "hebdomadaire";
    if (frequency === "DAILY") return "quotidien";
    return "à la demande";
  }

  private async assertTeamAdmin(teamId: string, userId: string) {
    const member = await this.prisma.teamMember.findFirst({
      where: {
        teamId,
        userId,
        isActive: true,
        role: { in: ["OWNER", "ADMIN"] },
      },
    });
    if (!member) {
      throw new ForbiddenException(
        "Only Team owners and admins can access audit reports",
      );
    }
  }

  private parseSummary(value: string): TeamAuditSummary | null {
    try {
      return JSON.parse(value) as TeamAuditSummary;
    } catch {
      return null;
    }
  }

  private parseStringArray(value: string): string[] {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed)
        ? parsed.filter((item) => typeof item === "string")
        : [];
    } catch {
      return [];
    }
  }
}
