import { Injectable } from "@nestjs/common";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { loadMe, type MeDto } from "@/modules/core/auth/auth.module";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { Onboarding } from "@/modules/core/onboarding/onboarding.module";

/** The signed-in person with their accounts, workspaces and each account's usage, in one answer. */
@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly entitlements: Entitlements,
    private readonly onboarding: Onboarding,
  ) {}

  me(userId: string): Promise<MeDto> {
    return loadMe(this.prisma, userId, this.clock.now(), (accountId) => this.entitlements.usage(accountId), (ids) => this.onboarding.forAccounts(ids));
  }
}
