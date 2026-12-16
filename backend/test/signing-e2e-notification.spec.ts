import "reflect-metadata";
import assert from "node:assert/strict";
import { TeamNotificationService } from "src/teamNotification/teamNotification.service";
import { SigningE2EService } from "src/signing/signing-e2e.service";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("signing E2E notifications");

testCase(
  "notifies active internal recipients after the requester finalizes the PDF",
  async () => {
    const notifications: Array<Record<string, unknown>> = [];
    let stored = false;
    let completed = false;
    const recipients = [
      {
        id: "recipient-a",
        userId: "member-a",
        role: "SIGNER",
        status: "SIGNED",
        email: "a@example.com",
        teamCompletionNotification: "encrypted-a",
      },
      {
        id: "recipient-b",
        userId: "inactive-member",
        role: "SIGNER",
        status: "SIGNED",
        email: "b@example.com",
        teamCompletionNotification: "encrypted-b",
      },
    ];
    const delivered: string[] = [];
    const notificationService = new TeamNotificationService(
      {
        user: {
          findUnique: async ({ where }: { where: { id: string } }) =>
            where.id === "member-a"
              ? {
                  signaturePushEnabled: true,
                  teamMemberships: [{ teamId: "team-1" }],
                }
              : null,
        },
        teamNotification: {
          create: async ({ data }: { data: Record<string, unknown> }) => {
            notifications.push(data);
            return { id: "notice", ...data };
          },
        },
      } as never,
      {
        sendToUser: async (userId: string) => {
          assert.equal(completed, true);
          delivered.push(userId);
        },
      } as never,
    );
    const service = new SigningE2EService(
      {
        $executeRaw: async () => 0,
        $transaction(work: (client: unknown) => unknown) {
          return work(this);
        },
        signatureDocument: {
          findFirst: async () => ({
            id: "document-1",
            creatorId: "creator-1",
            fileId: "file-1",
            fileName: "contract.pdf",
            isE2EEncrypted: true,
            status: "AWAITING_FINALIZATION",
            teamId: "team-1",
            recipients,
          }),
          updateMany: async ({ data }: { data: { status: string } }) => {
            completed = data.status === "COMPLETED";
            return { count: 1 };
          },
          findUnique: async () => ({ status: "AWAITING_FINALIZATION" }),
        },
        signatureAuditEvent: {
          findFirst: async () => ({ id: "pades-event" }),
        },
        signatureRecipient: {
          findMany: async () => recipients,
        },
        teamMember: {
          findMany: async () => [{ userId: "member-a" }],
        },
        teamAccessLog: { create: async () => ({}) },
        user: { findUnique: async () => null },
      } as never,
      { sendSigningMail: async () => undefined } as never,
      {
        storeFileByKey: async () => {
          stored = true;
        },
      } as never,
      { get: () => "https://privcloud.example" } as never,
      {} as never,
      notificationService,
      { createFinalEvidence: async () => ({}) } as never,
    );
    Object.assign(service, { createAuditEvent: async () => undefined });

    const result = await service.storeE2EFinal(
      "document-1",
      "creator-1",
      Buffer.from("encrypted-pdf"),
      "a".repeat(64),
    );

    assert.deepEqual(delivered, ["member-a"]);
    assert.equal(stored, true);
    assert.equal(completed, true);
    assert.deepEqual(result, { status: "COMPLETED" });
    assert.deepEqual(
      notifications.map((notification) => ({
        type: notification.type,
        userId: notification.userId,
        actorId: notification.actorId,
        encryptedMetadata: notification.encryptedMetadata,
      })),
      [
        {
          type: "SIGNATURE_COMPLETED",
          userId: "member-a",
          actorId: "creator-1",
          encryptedMetadata: "encrypted-a",
        },
      ],
    );
  },
);

void run();
