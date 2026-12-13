import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { AppConfig } from "../../../../config/app-config";
import type { AccountRole } from "../../../../generated/prisma/enums";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { REDIS } from "../../../../infra/redis/redis.module";
import { Notifications } from "../../notifications/notifications.module";
import { Entitlements } from "./entitlements";
import { PlanRequestsEvent } from "./entitlements.events";

/** One request per person and account a day, so the owner is not flooded. */
const REQUEST_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * "Ask the owner" (trial-and-limits.md, With no plan): someone who is not the owner asks the owner,
 * by email, to choose a plan. Only while the account has none.
 */
@Injectable()
export class PlanRequests {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
    private readonly notifications: Notifications,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PlanRequests.name);
  }

  async ask(accountId: string, role: AccountRole, requester: { id: string; name: string }): Promise<void> {
    if (role === "owner") throw new AppException(ErrorCode.forbidden, HttpStatus.FORBIDDEN, "The owner chooses the plan");
    const plan = await this.entitlements.plan(accountId);
    if (plan.limits) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The account has a plan");
    const taken = await this.redis.set(`plan-request:${accountId}:${requester.id}`, "1", "PX", REQUEST_WINDOW_MS, "NX");
    if (taken !== "OK") throw new AppException(ErrorCode.rate_limited, HttpStatus.TOO_MANY_REQUESTS, "Already asked today");
    const owner = await this.prisma.accountMember.findFirst({ where: { accountId, role: "owner" }, select: { user: { select: { name: true, email: true, locale: true } } } });
    if (!owner) return;
    const link = `${this.config.get("DASHBOARD_URL").replace(/\/+$/, "")}/accounts/${accountId}/billing/plans`;
    await this.notifications.send(
      { template: "plan_requested", to: owner.user.email, locale: owner.user.locale, params: { name: owner.user.name, requester: requester.name, link } },
      `plan-request-${accountId}-${requester.id}-${String(this.clock.now().getTime())}`,
    );
    this.logger.info({ event: PlanRequestsEvent.asked, accountId, requesterId: requester.id }, "Owner asked to choose a plan");
  }
}
