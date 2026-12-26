import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import type { CreditEntryKind } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { type Balances, giveBack, monthlyAfterRenewal, monthlyAfterReset, nextResetAfter, packTakenBack, type Rollover, spend } from "./credit-rules";
import type { CreditLedgerDto, CreditsDto } from "./entitlements.dto";
import { Entitlements, type Plan, toCreditsDto } from "./entitlements";
import { CreditsEvent } from "./entitlements.events";
import { accountNotFound, creditsExhausted } from "./errors";
import { PAYING_STATUSES } from "./limit-rules";

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaService;

/** Credits held for one AI action before it runs (ai-and-chat.md, Cost). */
export interface CreditHold {
  entryId: string;
  accountId: string;
  action: string;
  /** The most the action may use. */
  amount: number;
  /** What the hold took from packs: given back first. */
  fromPacks: number;
  /** The plan's credits are unlimited: nothing is held or taken. */
  unlimited: boolean;
}

/** What an action used, for the ledger: credits, and its cost, tokens, provider and model. */
export interface CreditSettlement {
  credits: number;
  detail: Record<string, unknown>;
}

const LEDGER_PAGE = 100;
const JOB_BATCH = 500;

/**
 * AI credits (add-ons-and-credits.md): the monthly balance and packs, and the ledger that records
 * every change. Every change locks the account's balance row and writes one ledger entry with the
 * balances after it, so the balances are always what the ledger adds up to.
 */
@Injectable()
export class Credits {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
    private readonly counters: DailyCounters,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(Credits.name);
  }

  // ---- Reading ----

  async view(accountId: string, db: Db = this.prisma): Promise<CreditsDto> {
    const [balance, plan] = await Promise.all([db.creditBalance.findUnique({ where: { accountId } }), this.entitlements.plan(accountId, db)]);
    return toCreditsDto(balance, plan);
  }

  /** Staff's view: newest first, a page at a time. `before` is the last entry's id of the page before. */
  async ledger(accountId: string, before?: string): Promise<CreditLedgerDto> {
    if (!(await this.prisma.account.findUnique({ where: { id: accountId }, select: { id: true } }))) throw accountNotFound();
    const rows = await this.prisma.creditEntry.findMany({
      where: { accountId },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: LEDGER_PAGE + 1,
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    });
    const page = rows.slice(0, LEDGER_PAGE);
    return {
      items: page.map((r) => ({ ...r, detail: (r.detail as Record<string, unknown> | null) ?? null })),
      nextCursor: rows.length > LEDGER_PAGE ? page[page.length - 1]!.id : null,
    };
  }

  // ---- Changes ----

  /**
   * A plan starts (a first subscription payment): the monthly balance resets to its
   * allowance, and resets fall on this day of the month from now on. Inside the starting transaction.
   */
  async startCycle(tx: Tx, accountId: string, anchorAt: Date): Promise<void> {
    const balance = await this.locked(tx, accountId);
    const plan = await this.entitlements.plan(accountId, tx);
    await this.reset(tx, accountId, balance, plan, anchorAt, null, "started");
  }

  /**
   * A paid next period started: its first month gets its own allowance (another package, or another
   * number of credit blocks). Credits reset by an hourly job and periods start by a daily one, so the
   * month may already have been granted under the period before; the difference is settled here.
   * A month not granted yet is left to the hourly job, which now reads the new plan. Inside the
   * renewing transaction.
   */
  async renewCycle(tx: Tx, accountId: string, startsAt: Date): Promise<void> {
    const balance = await this.locked(tx, accountId);
    const [plan, granted] = await Promise.all([this.entitlements.plan(accountId, tx), tx.creditEntry.findFirst({ where: { accountId, kind: "monthly_reset", at: { gte: startsAt } }, select: { id: true } })]);
    const credits = plan.limits.aiCredits;
    const allowance = credits.unlimited ? null : credits.max;
    if (!granted || allowance === balance.allowance) return;
    const monthly = monthlyAfterRenewal(balance.monthly, balance.allowance, allowance);
    await this.write(tx, accountId, "monthly_reset", balance, { monthly, packs: balance.packs }, { detail: { why: "renewed", plan: plan.source, allowance, before: balance.allowance }, allowance });
    this.logger.info({ event: CreditsEvent.reset, accountId, why: "renewed", plan: plan.source, allowance }, "Monthly credits brought to the new period's allowance");
  }

  /** The free account's credits (free-account.md): once, into the balance that never expires. Inside the activating transaction. */
  async addFree(tx: Tx, accountId: string, credits: number): Promise<void> {
    const balance = await this.locked(tx, accountId);
    await this.write(tx, accountId, "free_given", balance, { monthly: balance.monthly, packs: balance.packs + credits }, { detail: { credits } });
    this.logger.info({ event: CreditsEvent.freeGiven, accountId, credits }, "Free credits added");
  }

  /** A credit pack's payment is confirmed. Inside the transaction that records the add-on. */
  async addPack(tx: Tx, accountId: string, credits: number, paymentId: string): Promise<void> {
    const balance = await this.locked(tx, accountId);
    await this.write(tx, accountId, "pack_bought", balance, { monthly: balance.monthly, packs: balance.packs + credits }, { paymentId });
    this.logger.info({ event: CreditsEvent.packBought, accountId, credits, paymentId }, "Credit pack added");
  }

  /** A refunded pack takes back what is left of it. Inside the refund's transaction. */
  async removePack(tx: Tx, accountId: string, credits: number, paymentId: string): Promise<void> {
    const balance = await this.locked(tx, accountId);
    const taken = packTakenBack(balance.packs, credits);
    await this.write(tx, accountId, "pack_removed", balance, { monthly: balance.monthly, packs: balance.packs - taken }, { paymentId, detail: { bought: credits, taken } });
    this.logger.info({ event: CreditsEvent.packRemoved, accountId, bought: credits, taken, paymentId }, "Credit pack removed");
  }

  /** Staff gave credits (gifts.md): into the balance that never expires. Inside the gift's transaction. */
  async addGift(tx: Tx, accountId: string, credits: number, giftId: string): Promise<void> {
    const balance = await this.locked(tx, accountId);
    await this.write(tx, accountId, "gifted", balance, { monthly: balance.monthly, packs: balance.packs + credits }, { detail: { giftId } });
    this.logger.info({ event: CreditsEvent.gifted, accountId, credits, giftId }, "Credits given");
  }

  /** Staff took a gift of credits back: what is left of it, never more than the balance holds. Returns what was taken. */
  async removeGift(tx: Tx, accountId: string, credits: number, giftId: string): Promise<number> {
    const balance = await this.locked(tx, accountId);
    const taken = packTakenBack(balance.packs, credits);
    await this.write(tx, accountId, "gift_removed", balance, { monthly: balance.monthly, packs: balance.packs - taken }, { detail: { giftId, given: credits, taken } });
    this.logger.info({ event: CreditsEvent.giftRemoved, accountId, given: credits, taken, giftId }, "Given credits taken back");
    return taken;
  }

  /**
   * Holds the most one AI action may use, before it runs: from the monthly balance first, then
   * packs. Refused with `credits_exhausted` when not enough is left for it, with a plan or with
   * none (decided 2026-12-23: an account with no plan has credits of its own, so running short is
   * said as what it is, never as needing a plan). With no plan there are no monthly credits, and
   * only packs and given credits are spent.
   * Unlimited holds nothing. A plan whose monthly credits never started (before the hourly job
   * reached the account) starts them first. Checked and recorded in one transaction on the locked
   * balance: two actions at once cannot both take the last credits.
   */
  async hold(accountId: string, amount: number, action: string): Promise<CreditHold> {
    const result = await this.prisma.$transaction(async (tx) => {
      let balance = await this.locked(tx, accountId);
      const plan = await this.entitlements.plan(accountId, tx);
      // With no plan what is left of the old plan's month is not spendable: it goes first.
      if (plan.source === "none" ? balance.monthly > 0 : !balance.nextResetAt) {
        await this.reset(tx, accountId, balance, plan, this.clock.now(), null, "started");
        balance = await tx.creditBalance.findUniqueOrThrow({ where: { accountId } });
      }
      const taken = spend(balance, amount, plan.limits.aiCredits.unlimited);
      if (!taken) return "credits_exhausted" as const;
      const entryId = await this.write(tx, accountId, "held", balance, taken, { detail: { action, amount } });
      return { entryId, accountId, action, amount: taken.fromMonthly + taken.fromPacks, fromPacks: taken.fromPacks, unlimited: plan.limits.aiCredits.unlimited };
    });
    if (typeof result === "string") {
      this.logger.info({ event: CreditsEvent.refused, accountId, amount, reason: result }, "AI work refused");
      await this.counters.add("credits_refused");
      throw creditsExhausted();
    }
    return result;
  }

  /**
   * After the action: keeps what it used and gives the rest of the hold back. A failed action
   * settles 0, giving everything back. An action that cost more than its hold (the hold is sized
   * so this should not happen) also takes the difference, down to a balance of zero at most.
   * The entry carries what it cost. Returns the credits really taken.
   */
  async settle(hold: CreditHold, used: CreditSettlement): Promise<number> {
    const asked = Math.max(used.credits, 0);
    const credits = await this.prisma.$transaction(async (tx) => {
      const balance = await this.locked(tx, hold.accountId);
      const within = Math.min(asked, hold.amount);
      const back = giveBack(balance, hold.amount - within, hold.fromPacks);
      const over = hold.unlimited ? 0 : Math.min(asked - within, back.monthly + back.packs);
      const after = over > 0 ? spend(back, over, false)! : back;
      await this.write(tx, hold.accountId, "settled", balance, after, { detail: { action: hold.action, holdId: hold.entryId, held: hold.amount, credits: within + over, ...(over > 0 ? { overHold: over } : {}), ...used.detail } });
      return within + over;
    });
    if (credits > 0) await this.counters.add("credits_spent", credits);
    this.logger.info({ event: CreditsEvent.spent, accountId: hold.accountId, action: hold.action, held: hold.amount, credits }, "Credits settled");
    return credits;
  }

  // ---- The job ----

  /**
   * Hourly: resets every monthly balance whose day has come, to the allowance of the plan in force
   * then (plus rollover), and starts a cycle for accounts that have a plan but no running cycle
   * (accounts from before part D). With no plan, the monthly balance goes to 0 and stops resetting; packs stay. One
   * account failing never stops the others.
   */
  async runResets(): Promise<{ reset: number; adopted: number; failed: number }> {
    const now = this.clock.now();
    const summary = { reset: 0, adopted: 0, failed: 0 };

    const due = await this.prisma.creditBalance.findMany({ where: { nextResetAt: { lte: now } }, select: { accountId: true }, take: JOB_BATCH });
    for (const { accountId } of due) {
      try {
        const done = await this.prisma.$transaction(async (tx) => {
          const balance = await this.locked(tx, accountId);
          if (!balance.nextResetAt || balance.nextResetAt > now) return false;
          const plan = await this.entitlements.plan(accountId, tx);
          await this.reset(tx, accountId, balance, plan, balance.anchorAt ?? now, await this.rollover(tx, accountId, plan), "monthly");
          return true;
        });
        if (done) summary.reset += 1;
      } catch (err) {
        summary.failed += 1;
        this.logger.error({ event: CreditsEvent.jobFailed, accountId, err }, "Resetting an account's credits failed");
      }
    }

    const orphans = await this.prisma.account.findMany({
      where: {
        AND: [
          { OR: [{ credits: null }, { credits: { nextResetAt: null } }] },
          { subscriptions: { some: { status: { in: [...PAYING_STATUSES] } } } },
        ],
      },
      select: { id: true, subscriptions: { where: { status: { in: [...PAYING_STATUSES] } }, select: { activatedAt: true }, take: 1 } },
      take: JOB_BATCH,
    });
    for (const account of orphans) {
      const anchor = account.subscriptions[0]?.activatedAt ?? now;
      try {
        await this.prisma.$transaction((tx) => this.startCycle(tx, account.id, anchor));
        summary.adopted += 1;
      } catch (err) {
        summary.failed += 1;
        this.logger.error({ event: CreditsEvent.jobFailed, accountId: account.id, err }, "Starting an account's credits failed");
      }
    }

    if (due.length || orphans.length || summary.failed) this.logger.info({ event: CreditsEvent.jobRan, due: due.length, ...summary }, "Credit resets ran");
    return summary;
  }

  // ---- Inside ----

  /** The account's balance row, created empty if missing, locked until the transaction ends. */
  private async locked(tx: Tx, accountId: string) {
    await tx.$executeRaw`INSERT INTO "credit_balances" ("account_id", "monthly", "packs", "updated_at") VALUES (${accountId}::uuid, 0, 0, ${this.clock.now()}) ON CONFLICT ("account_id") DO NOTHING`;
    await tx.$queryRaw`SELECT 1 FROM "credit_balances" WHERE "account_id" = ${accountId}::uuid FOR UPDATE`;
    return tx.creditBalance.findUniqueOrThrow({ where: { accountId } });
  }

  /** The rollover of the subscription's current period; none with no plan. */
  private async rollover(tx: Tx, accountId: string, plan: Plan): Promise<Rollover | null> {
    if (plan.source !== "subscription") return null;
    const sub = await tx.subscription.findFirst({
      where: { accountId, status: { in: [...PAYING_STATUSES] } },
      select: { periods: { orderBy: { number: "desc" }, take: 1, select: { rolloverEnabled: true, rolloverCap: true } } },
    });
    const period = sub?.periods[0];
    return period ? { enabled: period.rolloverEnabled, cap: period.rolloverCap } : null;
  }

  private async reset(tx: Tx, accountId: string, balance: Balances, plan: Plan, anchorAt: Date, rollover: Rollover | null, why: "started" | "monthly"): Promise<void> {
    const now = this.clock.now();
    const active = plan.source !== "none";
    const credits = plan.limits.aiCredits;
    const allowance = credits.unlimited ? null : credits.max;
    const { monthly, carried } = active ? monthlyAfterReset(allowance, balance.monthly, rollover) : { monthly: 0, carried: 0 };
    const nextResetAt = active ? nextResetAfter(anchorAt, now) : null;
    await this.write(tx, accountId, "monthly_reset", balance, { monthly, packs: balance.packs }, { detail: { why, plan: plan.source, allowance, carried }, allowance, anchorAt, nextResetAt });
    this.logger.info({ event: CreditsEvent.reset, accountId, why, plan: plan.source, allowance, carried }, "Monthly credits reset");
  }

  /** Writes the balances and the one ledger entry that explains them. */
  private async write(
    tx: Tx,
    accountId: string,
    kind: CreditEntryKind,
    before: Balances,
    after: Balances,
    extra: { paymentId?: string; detail?: Record<string, unknown>; allowance?: number | null; anchorAt?: Date; nextResetAt?: Date | null },
  ): Promise<string> {
    const now = this.clock.now();
    await tx.creditBalance.update({
      where: { accountId },
      data: {
        monthly: after.monthly,
        packs: after.packs,
        updatedAt: now,
        ...(extra.allowance !== undefined ? { allowance: extra.allowance } : {}),
        ...(extra.anchorAt ? { anchorAt: extra.anchorAt } : {}),
        ...(extra.nextResetAt !== undefined ? { nextResetAt: extra.nextResetAt } : {}),
      },
    });
    const entry = await tx.creditEntry.create({
      select: { id: true },
      data: {
        accountId,
        at: now,
        kind,
        monthlyDelta: after.monthly - before.monthly,
        packsDelta: after.packs - before.packs,
        monthlyAfter: after.monthly,
        packsAfter: after.packs,
        paymentId: extra.paymentId ?? null,
        detail: (extra.detail ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    return entry.id;
  }
}
