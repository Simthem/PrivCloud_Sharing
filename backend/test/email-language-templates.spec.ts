import assert from "node:assert/strict";
import { EmailService } from "src/email/email.service";
import type { MailLanguage } from "src/email/mailLanguage.util";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("email language templates");

const values: Record<string, string> = {
  "general.appUrl": "https://example.test",
  "email.resetPasswordSubject": "Reset",
  "email.resetPasswordMessage": "Link: {url}",
  "email.resetPasswordSubjectTranslation": "Réinitialisation",
  "email.resetPasswordMessageTranslation": "Lien : {url}",
};

function serviceFor(language: MailLanguage | null) {
  const sent: { subject: string; text: string }[] = [];
  const service = new EmailService({
    get: (key: string) => values[key],
  } as never);
  service.recipientLanguage = async () => language;
  service.sendMail = async (_email: string, subject: string, text: string) => {
    sent.push({ subject, text });
  };
  return { service, sent };
}

testCase("a template follows the recipient's language", async () => {
  const url = "https://example.test/auth/resetPassword/link#token";
  for (const [language, expected] of [
    ["fr", { subject: "Réinitialisation", text: `Lien : ${url}` }],
    ["en", { subject: "Reset", text: `Link: ${url}` }],
    [
      null,
      {
        subject: "Reset / Réinitialisation",
        text: `Link: ${url}\n\n---\n\nLien : ${url}`,
      },
    ],
  ] as const) {
    const { service, sent } = serviceFor(language);
    await service.sendResetPasswordEmail("user@example.test", "token");
    assert.deepEqual(sent, [expected]);
  }
});

testCase(
  "a French default template keeps French as its main text",
  async () => {
    const sent: { subject: string; text: string }[] = [];
    const service = new EmailService({
      get: (key: string) =>
        ({
          "email.downloadNotificationSubject": "Téléchargé",
          "email.downloadNotificationMessage": "{shareName}",
          "email.downloadNotificationSubjectTranslation": "Downloaded",
          "email.downloadNotificationMessageTranslation": "{shareName}",
        })[key],
    } as never);
    service.recipientLanguage = async () => "en";
    service.sendMail = async (
      _email: string,
      subject: string,
      text: string,
    ) => {
      sent.push({ subject, text });
    };
    await service.sendDownloadNotification(
      "a@example.test",
      "x",
      "d",
      "u",
      true,
    );
    assert.deepEqual(sent, [
      { subject: "Downloaded", text: "Encrypted share" },
    ]);
  },
);

testCase(
  "without a prisma client the recipient's language is unknown",
  async () => {
    const service = new EmailService({ get: () => undefined } as never);
    assert.equal(await service.recipientLanguage("user@example.test"), null);
  },
);

void run();
