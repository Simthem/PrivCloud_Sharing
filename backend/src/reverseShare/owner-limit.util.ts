import { BadRequestException } from "@nestjs/common";
import moment from "moment";
import { ConfigService } from "src/config/config.service";
import { PrismaService } from "src/prisma/prisma.service";
import { isNeverExpiresDate } from "src/utils/date.util";

/** Latest date the owner may give a share, null when unbounded. */
export async function ownerCapOf(
  prisma: PrismaService,
  config: ConfigService,
  ownerId: string,
) {
  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: { isAdmin: true },
  });
  const max = config.get("share.maxExpiration");
  if (owner?.isAdmin || max.value === 0) return null;
  return moment().add(max.value, max.unit).toDate();
}

export function assertWithinCap(cap: Date | null, expiration: Date) {
  if (cap && (isNeverExpiresDate(expiration) || expiration > cap)) {
    throw new BadRequestException(
      "Expiration date exceeds maximum expiration date",
    );
  }
}
