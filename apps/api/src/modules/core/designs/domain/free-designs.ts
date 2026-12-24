import { Injectable } from "@nestjs/common";
import type { Prisma } from "@/generated/prisma/client";
import { PrismaService } from "@/infra/database/prisma.service";
import { freeDesignsLeft } from "./design-rules";

type Db = Prisma.TransactionClient | PrismaService;

/**
 * An account's free custom designs (docs/features/sites/custom-designs.md), worked out each time
 * from what gave and spent them, never stored: gifts staff gave and did not take back, what the
 * first paid package that includes any gave (once per account), less the requests a free design
 * paid for that were not declined or cancelled.
 */
@Injectable()
export class FreeDesigns {
  constructor(private readonly prisma: PrismaService) {}

  async left(accountId: string, db: Db = this.prisma): Promise<number> {
    const [given, firstIncluding, spent] = await Promise.all([
      db.accountGift.aggregate({ where: { accountId, feature: "customDesigns", revokedAt: null }, _sum: { quantity: true } }),
      // Once per account: only the first period ever paid for a package that includes any counts,
      // not its renewals, and not a later package that includes some too. A refunded one gave nothing.
      db.subscriptionPeriod.findFirst({
        where: { subscription: { accountId }, packageVersion: { customDesigns: { gt: 0 } }, payment: { refunds: { none: {} } } },
        orderBy: { startsAt: "asc" },
        select: { packageVersion: { select: { customDesigns: true } } },
      }),
      db.designRequest.count({ where: { accountId, paidWith: "free", status: { notIn: ["declined", "cancelled"] } } }),
    ]);
    return freeDesignsLeft(given._sum.quantity ?? 0, firstIncluding?.packageVersion.customDesigns ?? 0, spent);
  }
}
