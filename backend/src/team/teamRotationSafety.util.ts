import type { Prisma } from "@prisma/client";

export const activeTeamRotationStatuses = [
  "PREPARING",
  "REENCRYPTING",
  "PAUSED",
];

export const cancellableTeamRotation: Prisma.TeamKeyRotationWhereInput = {
  status: { in: activeTeamRotationStatuses },
  processedFiles: 0,
  OR: [
    { contentRewriteStarted: false },
    { contentRewriteStarted: null, totalFiles: 0 },
  ],
};

export function canCancelTeamRotation(rotation: {
  processedFiles: number;
  contentRewriteStarted: boolean | null;
  totalFiles: number;
}) {
  return (
    rotation.processedFiles === 0 &&
    (rotation.contentRewriteStarted === false ||
      (rotation.contentRewriteStarted === null && rotation.totalFiles === 0))
  );
}
