import "reflect-metadata";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { FileController } from "src/file/file.controller";
import { TeamService } from "src/team/team.service";
import { canCancelTeamRotation } from "src/team/teamRotationSafety.util";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("Team rotation safety");

testCase("only rotations with untouched contents can be cancelled", () => {
  const state = { processedFiles: 0, totalFiles: 1 };
  assert.equal(
    canCancelTeamRotation({ ...state, contentRewriteStarted: false }),
    true,
  );
  assert.equal(
    canCancelTeamRotation({ ...state, contentRewriteStarted: true }),
    false,
  );
  assert.equal(
    canCancelTeamRotation({ ...state, contentRewriteStarted: null }),
    false,
  );
  assert.equal(
    canCancelTeamRotation({
      ...state,
      contentRewriteStarted: null,
      totalFiles: 0,
    }),
    true,
  );
  assert.equal(
    canCancelTeamRotation({
      ...state,
      contentRewriteStarted: false,
      processedFiles: 1,
    }),
    false,
  );
});

testCase(
  "clearing an initiator's key preserves a rotation once rewriting started",
  async () => {
    let cleared = false;
    let pending = true;
    const tx = {
      $queryRaw: async () => [],
      teamKeyRotation: {
        updateMany: async ({ where }) => {
          assert.equal(where.startedById, "owner");
          assert.equal(where.processedFiles, 0);
          return { count: pending ? 0 : 1 };
        },
        findFirst: async () => (pending ? { id: "rotation" } : null),
      },
      teamMember: {
        update: async () => {
          cleared = true;
        },
      },
    };
    const service = {
      logAccess: async () => undefined,
      prisma: {
        teamMember: {
          findUnique: async () => ({ id: "member", isActive: true }),
        },
        user: { findUnique: async () => null },
        $transaction: async (job) => job(tx),
      },
    };
    await assert.rejects(
      TeamService.prototype.clearTeamKey.call(service, "team", "owner"),
      { status: 409 },
    );
    assert.equal(cleared, false);
    pending = false;
    assert.deepEqual(
      await TeamService.prototype.clearTeamKey.call(service, "team", "owner"),
      { success: true },
    );
    assert.equal(cleared, true);
  },
);

testCase(
  "an empty file name is written only after claiming an active rotation",
  async () => {
    const actions: string[] = [];
    const controller = Object.create(FileController.prototype);
    let active = false;
    controller.prisma = {
      share: { findFirst: async () => ({ teamFolder: { teamId: "team" } }) },
      file: {
        findFirst: async () => ({ metadataScheme: 1, size: "0" }),
        update: async () => actions.push("file"),
      },
      teamKeyRotation: {
        findFirst: async () => ({
          completedFileIds: "[]",
          status: "PREPARING",
        }),
        updateMany: async ({ where, data }) => {
          if (data.contentRewriteStarted) {
            assert.equal(where.startedById, "owner");
            assert.equal(where.team.members.some.isActive, true);
            actions.push("claim");
            return { count: active ? 1 : 0 };
          }
          assert.equal(where.completedFileIds, "[]");
          assert.equal(data.processedFiles, 1);
          actions.push("progress");
          return { count: 1 };
        },
      },
    };
    const metadata = randomBytes(92).toString("base64url");
    const rewrite = () =>
      controller.reencryptName(
        { rotationId: "8f0e3584-d73a-4dd9-ac91-ecf436137a3d" },
        "share",
        "file",
        { user: { id: "owner" } },
        metadata,
      );
    await assert.rejects(rewrite(), { status: 409 });
    assert.deepEqual(actions, ["claim"]);
    actions.length = 0;
    active = true;
    await rewrite();
    assert.deepEqual(actions, ["claim", "file", "progress"]);
  },
);

testCase(
  "the last chunk cannot replace a Team file after cancellation",
  async () => {
    const controller = Object.create(FileController.prototype);
    const actions: string[] = [];
    let active = false;
    controller.fileService = {
      replaceFileContent: async () => {
        actions.push("replace");
      },
    };
    controller.prisma = {
      share: {
        findUnique: async () => ({
          cryptoScheme: null,
          teamFolderId: "folder",
        }),
        findFirst: async () => ({ teamFolder: { teamId: "team" } }),
      },
      file: { findFirst: async () => ({ metadataScheme: null }) },
      teamKeyRotation: {
        findFirst: async () => ({
          completedFileIds: "[]",
          status: "PREPARING",
        }),
        updateMany: async ({ data }) => {
          actions.push(data.contentRewriteStarted ? "claim" : "progress");
          return { count: active ? 1 : 0 };
        },
      },
    };
    const replace = (rotationId?: string) =>
      controller.reencrypt(
        { chunkIndex: "0", totalChunks: "1", rotationId },
        randomBytes(48),
        "share",
        "file",
        { user: { id: "owner" } },
      );
    const rotationId = "8f0e3584-d73a-4dd9-ac91-ecf436137a3d";
    await assert.rejects(replace(), { status: 400 });
    assert.deepEqual(actions, []);
    await assert.rejects(replace(rotationId), { status: 409 });
    assert.deepEqual(actions, ["claim"]);
    actions.length = 0;
    active = true;
    await replace(rotationId);
    assert.deepEqual(actions, ["claim", "replace", "progress"]);
  },
);

void run();
