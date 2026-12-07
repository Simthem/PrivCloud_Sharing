import "reflect-metadata";
import assert from "node:assert/strict";
import { BadRequestException } from "@nestjs/common";
import { ReverseShareService } from "src/reverseShare/reverseShare.service";
import { assertWithinCap } from "src/reverseShare/owner-limit.util";
import { ShareService } from "src/share/share.service";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("reverse share duration");

const DAY = 86_400_000;
const NEVER = new Date(0);

const buildService = (isAdmin: boolean, maxDays: number) => {
  const created: Record<string, unknown>[] = [];
  const prisma = {
    user: { findUnique: async () => ({ isAdmin }) },
    reverseShare: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        created.push(data);
        return { token: data.token };
      },
    },
  };
  const config = { get: () => ({ value: maxDays, unit: "days" }) };
  const service = new ReverseShareService(
    config as never,
    prisma as never,
    {} as never,
  );
  return { service, created };
};

const link = (shareExpiration: Date, maxShareDuration: string | null) => ({
  creatorId: "owner",
  shareExpiration,
  maxShareDuration,
});

const days = (date: Date) => Math.round((date.getTime() - Date.now()) / DAY);

const createLink = (shareExpiration: string, maxShareDuration?: string) => ({
  shareExpiration,
  maxShareDuration,
  maxShareSize: "1000",
  maxUseCount: 1,
  sendEmailNotification: false,
  simplified: false,
  publicAccess: true,
});

testCase("the owner's duration applies to every link", async () => {
  const { service } = buildService(false, 30);
  for (const end of [NEVER, new Date(Date.now() + DAY)]) {
    const expiration = await service.shareExpirationFor(
      link(end, "10-days"),
      NEVER,
    );
    assert.equal(days(expiration), 10);
  }
});

testCase("the administrator's limit bounds every link upload", async () => {
  const { service } = buildService(false, 30);
  for (const rs of [
    link(new Date(Date.now() + 365 * DAY), null),
    link(NEVER, "2-years"),
    link(NEVER, "never"),
    link(NEVER, null),
  ]) {
    assert.equal(days(await service.shareExpirationFor(rs, NEVER)), 30);
  }
});

testCase(
  "an older link without duration keeps its owner's choices",
  async () => {
    const { service } = buildService(false, 30);
    const end = new Date(Date.now() + 3 * DAY);
    const finite = await service.shareExpirationFor(link(end, null), NEVER);
    assert.equal(finite.getTime(), end.getTime());
    const unlimited = buildService(false, 0).service;
    assert.equal(
      days(await unlimited.shareExpirationFor(link(NEVER, null), NEVER)),
      30,
    );
  },
);

testCase("without a limit the owner's choice stands", async () => {
  const { service } = buildService(false, 0);
  const expiration = await service.shareExpirationFor(
    link(NEVER, "never"),
    NEVER,
  );
  assert.equal(expiration.getTime(), 0);
  const asked = await service.shareExpirationFor(
    link(NEVER, null),
    new Date(Date.now() + 2 * DAY),
  );
  assert.equal(days(asked), 2);
  const tooLong = await service.shareExpirationFor(
    link(NEVER, null),
    new Date(Date.now() + 400 * DAY),
  );
  assert.equal(days(tooLong), 30);
});

testCase("the administrator is never limited", async () => {
  const { service, created } = buildService(true, 30);
  const expiration = await service.shareExpirationFor(
    link(NEVER, "never"),
    NEVER,
  );
  assert.equal(expiration.getTime(), 0);
  await service.create(createLink("never", "never") as never, "admin");
  assert.equal(created[0].maxShareDuration, "never");
});

testCase("a limited account cannot go past the limit", async () => {
  const { service } = buildService(false, 30);
  for (const dto of [
    createLink("never", "never"),
    createLink("never", "2-months"),
    createLink("5-days", "45-days"),
  ]) {
    await assert.rejects(
      service.create(dto as never, "owner"),
      (error: unknown) => error instanceof BadRequestException,
    );
  }
});

testCase("the link lifetime does not depend on the limit", async () => {
  const { service, created } = buildService(false, 30);
  await service.create(createLink("never", "20-days") as never, "owner");
  await service.create(createLink("1-years", "20-days") as never, "owner");
  assert.equal(created[0].maxShareDuration, "20-days");
  assert.equal(created[1].maxShareDuration, "20-days");
});

testCase("an update follows the same limits", async () => {
  const { service } = buildService(false, 30);
  const updates: Record<string, unknown>[] = [];
  Object.assign((service as unknown as { prisma: object }).prisma, {
    reverseShare: {
      findUnique: async () => ({
        creatorId: "owner",
        shareExpiration: new Date(Date.now() + DAY),
      }),
      update: async ({ data }: { data: Record<string, unknown> }) =>
        updates.push(data),
    },
  });
  for (const maxShareDuration of ["never", "31-days"]) {
    await assert.rejects(
      service.update("rs", { maxShareDuration } as never),
      (error: unknown) => error instanceof BadRequestException,
    );
  }
  await service.update("rs", { maxShareDuration: "7-days" } as never);
  assert.equal(updates[0].maxShareDuration, "7-days");
});

testCase("a file request lifetime follows its requester's limit", async () => {
  const member = buildService(false, 30).service;
  assert.equal(days(await member.lifetimeExpiration("owner", "10-days")), 10);
  assert.equal(days(await member.lifetimeExpiration("owner", "2-years")), 30);
  assert.equal(days(await member.lifetimeExpiration("owner", "never")), 30);
  const admin = await buildService(true, 30).service.lifetimeExpiration(
    "owner",
    "never",
  );
  assert.equal(admin.getTime(), 0);

  const cap = new Date(Date.now() + 30 * DAY);
  assert.doesNotThrow(() =>
    assertWithinCap(cap, new Date(Date.now() + 10 * DAY)),
  );
  for (const tooLong of [new Date(Date.now() + 40 * DAY), NEVER]) {
    assert.throws(() => assertWithinCap(cap, tooLong), BadRequestException);
  }
  assert.doesNotThrow(() => assertWithinCap(null, NEVER));
});

testCase(
  "an owner-set lifetime counts from the end of the upload",
  async () => {
    const shares: Omit<ShareService, never> & {
      prisma: unknown;
      reverseShareService: unknown;
    } = Object.create(ShareService.prototype);
    shares.reverseShareService = buildService(false, 30).service;
    shares.prisma = {
      teamFileRequest: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          where.id === "set"
            ? { creatorId: "requester", maxShareDuration: "5-days" }
            : { creatorId: "requester", maxShareDuration: null },
      },
    };
    const end = (share: object) =>
      (
        shares as unknown as {
          ownerSetExpiration: (_share: object) => Promise<Date | null>;
        }
      ).ownerSetExpiration(share);
    assert.equal(
      days((await end({ reverseShare: link(NEVER, "7-days") }))!),
      7,
    );
    assert.equal(await end({ reverseShare: link(NEVER, null) }), null);
    assert.equal(days((await end({ teamFileRequestId: "set" }))!), 5);
    assert.equal(await end({ teamFileRequestId: "legacy" }), null);
    assert.equal(await end({}), null);
  },
);

void run();
