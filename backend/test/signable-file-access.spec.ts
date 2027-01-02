import "reflect-metadata";
import assert from "node:assert/strict";
import { TeamService } from "src/team/team.service";
import { createUnitTestRunner } from "./unit-test";

const { testCase, run } = createUnitTestRunner("signable file access");

const pdf = (id: string) => ({ id, name: `${id}.pdf`, size: "1" });
const rule = (
  id: string,
  permission: string,
  canRequestSignature: boolean,
) => ({
  fileId: id,
  permission,
  canRequestSignature,
  file: {
    ...pdf(id),
    share: {
      id: "s1",
      teamFolderId: "folder",
      isE2EEncrypted: false,
      teamFolder: { name: "Folder" },
    },
  },
});

testCase("a rule on a file decides whether it can be signed", async () => {
  const team = Object.create(TeamService.prototype) as TeamService;
  Object.assign(team, {
    prisma: {
      teamMember: {
        findMany: async () => [
          { id: "m1", role: "MEMBER", teamId: "t1", team: { name: "Team" } },
        ],
      },
      teamFolderAccess: {
        findMany: async () => [
          { folderId: "folder", folder: { name: "Folder" } },
        ],
      },
      fileAccess: {
        findMany: async () => [
          rule("denied", "DENY", true),
          rule("read-only", "READ", false),
          rule("allowed", "READ", true),
        ],
      },
      share: {
        findMany: async ({ where }: { where: { teamFolderId?: unknown } }) =>
          where.teamFolderId
            ? [
                {
                  id: "s1",
                  teamFolderId: "folder",
                  isE2EEncrypted: false,
                  files: ["plain", "denied", "read-only", "allowed"].map(pdf),
                },
              ]
            : [],
      },
    },
  });
  const files = await team.getSignableFiles("u1");
  assert.deepEqual(files.map(({ fileId }) => fileId).sort(), [
    "allowed",
    "plain",
  ]);
});

void run();
