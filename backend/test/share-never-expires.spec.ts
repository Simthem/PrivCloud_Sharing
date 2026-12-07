import "reflect-metadata";
import assert from "node:assert/strict";
import { BadRequestException } from "@nestjs/common";
import { ShareService } from "src/share/share.service";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("never-expiring share");

const PAST_GUARD = "past-the-expiration-checks";

type Limits = { anonymous: number; max: number };

const buildService = (
  limits: Limits,
  reverseShare: { shareExpiration: Date } | null = null,
) => {
  const config = {
    get: (key: string) => ({
      value:
        key === "share.anonymousMaxExpiration" ? limits.anonymous : limits.max,
      unit: "days",
    }),
  };
  const service = new ShareService(
    {} as never,
    config as never,
    {} as never,
    {} as never,
    config as never,
    {} as never,
    { getByToken: async () => reverseShare } as never,
    {} as never,
    {} as never,
  );
  Object.assign(service, {
    assertUploadsOpen: () => undefined,
    isShareIdAvailable: async () => ({ isAvailable: true }),
    logger: {
      debug: () => undefined,
      warn: () => undefined,
      error: () => undefined,
      log: () => undefined,
    },
  });
  return service;
};

const neverShare = () =>
  ({
    id: "a".repeat(40),
    expiration: "never",
    isE2EEncrypted: false,
    get recipients() {
      throw new Error(PAST_GUARD);
    },
  }) as never;

const member = { id: "u1", isAdmin: false } as never;
const admin = { id: "a1", isAdmin: true } as never;

const isRefusal = (error: unknown) => error instanceof BadRequestException;
const passesChecks = (error: unknown) =>
  error instanceof Error && error.message === PAST_GUARD;

testCase("refuses a never-expiring share to a limited visitor", async () => {
  await assert.rejects(
    buildService({ anonymous: 5, max: 0 }).create(neverShare()),
    isRefusal,
  );
});

testCase("applies the administrator's limit to other accounts", async () => {
  await assert.rejects(
    buildService({ anonymous: 5, max: 30 }).create(neverShare(), member),
    isRefusal,
  );
});

testCase("allows never-expiring shares when no limit is set", async () => {
  await assert.rejects(
    buildService({ anonymous: 5, max: 0 }).create(neverShare(), member),
    passesChecks,
  );
});

testCase("keeps the administrator unlimited", async () => {
  await assert.rejects(
    buildService({ anonymous: 5, max: 30 }).create(neverShare(), admin),
    passesChecks,
  );
});

void run();
