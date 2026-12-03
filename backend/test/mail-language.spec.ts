import "reflect-metadata";
import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { EmailService } from "src/email/email.service";
import { DownloadNotificationService } from "src/downloadNotification/downloadNotification.service";
import { JwtStrategy } from "src/auth/strategy/jwt.strategy";
import {
  type MailLanguage,
  localizedSubject,
  localizedText,
  mailLanguageOf,
  requestMailLanguage,
} from "src/email/mailLanguage.util";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("mail language");

testCase("site locales map to French or English mails", () => {
  assert.equal(mailLanguageOf("fr-FR"), "fr");
  assert.equal(mailLanguageOf("FR"), "fr");
  assert.equal(mailLanguageOf("en-US"), "en");
  assert.equal(mailLanguageOf("de-DE"), "en");
  assert.equal(mailLanguageOf(""), null);
  assert.equal(mailLanguageOf("fr;q=1<script>"), null);
  assert.equal(mailLanguageOf({ toString: () => "fr" }), null);
});

testCase("the chosen site language wins over the device language", () => {
  const request = (cookies: object, header?: string) =>
    ({
      cookies,
      headers: header ? { "accept-language": header } : {},
    }) as never;
  assert.equal(requestMailLanguage(request({ language: "fr-FR" }, "en")), "fr");
  assert.equal(requestMailLanguage(request({}, "en-GB,fr;q=0.8")), "en");
  assert.equal(requestMailLanguage(request({}, "fr-CA")), "fr");
  assert.equal(requestMailLanguage(request({})), null);
});

testCase("a known language gets one text, an unknown one gets both", () => {
  assert.equal(localizedText("fr", "Bonjour", "Hello"), "Bonjour");
  assert.equal(localizedText("en", "Bonjour", "Hello"), "Hello");
  assert.equal(
    localizedText(null, "Bonjour", "Hello"),
    "Bonjour\n\n---\n\nHello",
  );
  assert.equal(
    localizedSubject(undefined, "Sujet", "Subject"),
    "Sujet / Subject",
  );
});

testCase(
  "a request records the account's language only when it changes",
  async () => {
    const secret = crypto.randomBytes(32).toString("base64url");
    const updates: unknown[] = [];
    const user = {
      id: "user-1",
      language: "en",
      emailVerifiedAt: new Date(),
      emailVerificationRequiredAt: null,
      subscription: null,
      teamMemberships: [],
    };
    const prisma = {
      user: {
        findFirst: async () => user,
        update: async (query: unknown) => {
          updates.push(query);
          return user;
        },
      },
      refreshToken: {
        findUnique: async () => ({
          userId: "user-1",
          expiresAt: new Date(Date.now() + 60_000),
          user,
        }),
      },
    };
    const strategy = new (JwtStrategy as unknown as new (
      ...args: unknown[]
    ) => {
      validate: (request: unknown, payload: unknown) => Promise<unknown>;
    })({ get: () => secret }, prisma, { assertAccess: async () => undefined });
    const payload = { sub: "user-1", refreshTokenId: "session-1" };
    await strategy.validate(
      { cookies: { language: "en-US" }, headers: {} },
      payload,
    );
    assert.deepEqual(updates, []);
    await strategy.validate(
      { cookies: { language: "fr-FR" }, headers: {} },
      payload,
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(updates, [
      { where: { id: "user-1" }, data: { language: "fr" } },
    ]);
  },
);

testCase(
  "notifications render each locale with generic encrypted share names",
  async () => {
    const values: Record<string, string> = {
      "general.appUrl": "https://example.test",
      "email.downloadWeeklySubject": "Résumé hebdomadaire",
      "email.downloadWeeklySubjectTranslation": "Weekly summary",
      "email.downloadWeeklyMessage": "Vos téléchargements : {digest}",
      "email.downloadWeeklyMessageTranslation": "Your downloads: {digest}",
      "email.downloadNotificationSubject": "Téléchargement",
      "email.downloadNotificationSubjectTranslation": "Download",
      "email.downloadNotificationMessage": "{shareName} {date} {shareUrl}",
      "email.downloadNotificationMessageTranslation":
        "{shareName} {date} {shareUrl}",
      "email.teamShareNotificationSubject": "Nouveau partage",
      "email.teamShareNotificationSubjectTranslation": "New share",
      "email.teamShareNotificationMessage":
        "{sender} : {fileName} dans {teamName}",
      "email.teamShareNotificationMessageTranslation":
        "{sender}: {fileName} in {teamName}",
    };
    let language: MailLanguage | null = "en";
    const service = new EmailService({
      get: (key: string) => values[key],
    } as never);
    service.recipientLanguage = async () => language;
    const sent: { subject: string; text: string }[] = [];
    service.sendMail = async (_email, subject, text) => {
      sent.push({ subject, text });
    };
    const address = "recipient@example.test";
    const entries = [
      {
        shareName: "private title",
        count: 2,
        shareId: "share",
        encrypted: true,
      },
    ];
    const url = "https://example.test/s/share";

    await service.sendDownloadDigest(address, entries, "weekly");
    assert.deepEqual(sent.pop(), {
      subject: "Weekly summary",
      text: `Your downloads: - "Encrypted share": 2 downloads -- ${url}`,
    });
    await service.sendDownloadNotification(
      address,
      "private title",
      "2026-11-30",
      url,
      true,
    );
    assert.deepEqual(sent.pop(), {
      subject: "Download",
      text: `Encrypted share 2026-11-30 ${url}`,
    });

    language = "fr";
    await service.sendDownloadDigest(address, entries, "weekly");
    assert.deepEqual(sent.pop(), {
      subject: "Résumé hebdomadaire",
      text: `Vos téléchargements : - "Partage chiffré": 2 téléchargements -- ${url}`,
    });

    language = null;
    await service.sendTeamShareNotificationEmail(address);
    assert.deepEqual(sent.pop(), {
      subject: "Nouveau partage / New share",
      text: "Un membre de votre équipe : un nouveau fichier chiffré dans votre équipe\n\n---\n\nA member of your team: a new encrypted file in your team",
    });
  },
);

testCase(
  "weekly summaries acknowledge only the events included in a sent mail",
  async () => {
    const eligible: unknown[] = [];
    const acknowledged: Record<string, unknown>[] = [];
    const shares = [
      {
        id: "successful",
        name: "Open",
        creator: { email: "first@example.test" },
        _count: { downloadEvents: 1 },
      },
      {
        id: "failed",
        name: "Retry",
        creator: { email: "second@example.test" },
        _count: { downloadEvents: 1 },
      },
    ];
    const service = new DownloadNotificationService(
      {
        share: {
          findMany: async (query) => {
            eligible.push(query.where.downloadEvents.some);
            assert.deepEqual(
              query.include._count.select.downloadEvents.where,
              eligible[0],
            );
            return shares;
          },
        },
        downloadEvent: {
          updateMany: async (query) => acknowledged.push(query.where),
        },
        runWithAdvisoryLock: async (_key, _name, job) => {
          await job();
          return { acquired: true };
        },
      } as never,
      {
        sendDownloadDigest: async (address) => {
          if (address === "second@example.test")
            throw new Error("SMTP unavailable");
        },
      } as never,
      {} as never,
      {} as never,
    );
    await service.processWeeklySummary();
    const pending = eligible[0] as {
      notified: boolean;
      createdAt: { lt: Date };
    };
    assert.ok(pending.createdAt.lt instanceof Date);
    assert.deepEqual(acknowledged, [
      { shareId: { in: ["successful"] }, ...pending },
    ]);
  },
);

void run();
