import { ApiProperty } from "@nestjs/swagger";
import { regionForCountry } from "@orvia/content";
import { AccountRole, AccountSuspensionReason, Currency, Locale, PriceRegion, SubscriptionStatus } from "../../../../generated/prisma/enums";
import type { PrismaService } from "../../../../infra/database/prisma.service";
import { PLAN_SOURCES, type PlanSource, planSource, UsageDto } from "../../entitlements/entitlements.module";
import { emailHash } from "../../notifications/notifications.module";

export class MeUserDto {
  @ApiProperty({ format: "uuid", example: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f" })
  id: string;

  @ApiProperty({ description: "Lowercase.", example: "owner@example.test" })
  email: string;

  @ApiProperty({ example: "Test Owner" })
  name: string;

  @ApiProperty({ description: "The language of the dashboard and of emails.", enum: Locale, enumName: "Locale", example: "en" })
  locale: Locale;
}

/** The user as `auth_me` returns them: the profile, and what the dashboard warns about. */
export class MeSignedInUserDto extends MeUserDto {
  @ApiProperty({ description: "Emails to this address stopped: it bounced or marked our email as spam. The dashboard asks the user to change it.", example: false })
  emailSuppressed: boolean;

  @ApiProperty({ description: "Someone asked to recover this owner's access and the request is linked to their account: the dashboard offers \"This wasn't me\".", example: false })
  recoveryRequestWaiting: boolean;
}

/** Staff stopped the account (admin-views-bounces-and-recovery.md, Suspending an account). */
export class MeSuspensionDto {
  @ApiProperty({ description: "Why, as a key the dashboard translates.", enum: AccountSuspensionReason, enumName: "AccountSuspensionReason", example: "payment_issue" })
  reason: AccountSuspensionReason;

  @ApiProperty({ type: String, nullable: true, description: "Words from Orvia's team to the customer, shown as written (English).", example: "Contact support to update your billing details." })
  message: string | null;

  @ApiProperty({ type: String, format: "date-time", example: "2026-01-05T09:00:00.000Z" })
  since: Date;
}

export class MeSubscriptionDto {
  @ApiProperty({ enum: SubscriptionStatus, enumName: "SubscriptionStatus", example: "active" })
  status: SubscriptionStatus;

  @ApiProperty({ description: "The package's key.", example: "starter" })
  packageKey: string;

  @ApiProperty({ description: "Paid with simulated money: label it \"test\"." })
  simulated: boolean;
}

export class MeAccountDto {
  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  id: string;

  @ApiProperty({ description: "The caller's role in this account.", enum: AccountRole, enumName: "AccountRole", example: "owner" })
  role: AccountRole;

  @ApiProperty({ description: "ISO 3166-1 alpha-2.", example: "EG" })
  billingCountry: string;

  @ApiProperty({ enum: Currency, enumName: "Currency", example: "EGP" })
  currency: Currency;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "Set while the account is scheduled for deletion: the date it is deleted. Its workspaces are left out of `workspaces`." })
  deletionScheduledFor: Date | null;

  @ApiProperty({ type: [String], description: "Names of the workspaces the caller can open in this account, oldest first, also while it is being deleted: accounts have no name of their own.", example: ["Test Business 1"] })
  workspaceNames: string[];

  @ApiProperty({ type: MeSuspensionDto, nullable: true, description: "Set while staff have suspended the account: its workspaces stay listed, but only export, deletion, leave and billing work." })
  suspension: MeSuspensionDto | null;

  @ApiProperty({ enum: PriceRegion, enumName: "PriceRegion", description: "From the billing country: which prices the account pays (subscriptions-and-payments.md)." })
  region: PriceRegion;

  @ApiProperty({ type: MeSubscriptionDto, nullable: true, description: "The live subscription (pending_payment, active or past_due); null when there is none." })
  subscription: MeSubscriptionDto | null;

  @ApiProperty({ enum: PLAN_SOURCES, enumName: "PlanSource", description: "Where the account's limits come from (trial-and-limits.md). `none`: adding people or workspaces is refused." })
  plan: PlanSource;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "While the trial counts: when it ends." })
  trialEndsAt: Date | null;

  @ApiProperty({ enum: ["trial", "subscription"], nullable: true, description: "With no plan: what ended, `subscription` when one was ever paid for, else `trial`; null when the account never had a plan, or has one now." })
  planEnded: "trial" | "subscription" | null;

  @ApiProperty({ type: UsageDto, description: "What the account may add and what it uses, with add-ons and the AI credits left: the same as `usage_get`, so the app knows its limits from the start (trial-and-limits.md)." })
  usage: UsageDto;
}

export class MeWorkspaceDto {
  @ApiProperty({ format: "uuid", example: "5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e" })
  id: string;

  @ApiProperty({ format: "uuid", example: "8a1d2c3b-4e5f-4a6b-9c7d-0e1f2a3b4c5d" })
  accountId: string;

  @ApiProperty({ example: "Test Business 1" })
  name: string;
}

/** Everything the dashboard needs to start, in one call. */
export class MeDto {
  @ApiProperty({ type: MeSignedInUserDto })
  user: MeSignedInUserDto;

  @ApiProperty({ type: [MeAccountDto] })
  accounts: MeAccountDto[];

  @ApiProperty({ type: [MeWorkspaceDto], description: "The workspaces the caller can open: all of an account they administer, else those given to them. None of an account scheduled for deletion." })
  workspaces: MeWorkspaceDto[];
}

/** `usageOf` answers each account's usage (Entitlements.usage). */
export async function loadMe(prisma: PrismaService, userId: string, now: Date, usageOf: (accountId: string) => Promise<UsageDto>): Promise<MeDto> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      locale: true,
      memberships: {
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          account: { select: { id: true, billingCountry: true, currency: true, workspaces: { orderBy: { createdAt: "asc" }, select: { id: true, accountId: true, name: true } } } },
          workspaces: { select: { workspace: { select: { id: true, accountId: true, name: true, createdAt: true } } } },
        },
      },
    },
  });

  const { memberships, ...profile } = user;
  const [suppressed, recoveries] = await Promise.all([
    prisma.emailSuppression.count({ where: { emailHash: emailHash(user.email) } }),
    prisma.accountRecoveryRequest.count({ where: { userId, status: "linked" } }),
  ]);
  const deletions = await prisma.accountDeletion.findMany({ where: { accountId: { in: memberships.map((m) => m.account.id) }, status: "scheduled" }, select: { accountId: true, dueAt: true } });
  const dueAt = new Map(deletions.map((d) => [d.accountId, d.dueAt]));
  const suspensions = await prisma.accountSuspension.findMany({ where: { accountId: { in: memberships.map((m) => m.account.id) }, liftedAt: null }, select: { accountId: true, reason: true, message: true, suspendedAt: true } });
  const suspended = new Map(suspensions.map((s) => [s.accountId, { reason: s.reason, message: s.message, since: s.suspendedAt }]));
  const subscriptions = await prisma.subscription.findMany({
    where: { accountId: { in: memberships.map((m) => m.account.id) }, status: { in: ["pending_payment", "active", "past_due"] } },
    select: { accountId: true, status: true, package: { select: { key: true } }, payments: { where: { kind: "charge" }, orderBy: { createdAt: "desc" }, take: 1, select: { simulated: true } } },
  });
  const trials = await prisma.accountTrial.findMany({ where: { accountId: { in: memberships.map((m) => m.account.id) } }, select: { accountId: true, endsAt: true, replacedAt: true } });
  const trialOf = new Map(trials.map((t) => [t.accountId, t]));
  const paidBefore = new Set(
    (await prisma.subscription.findMany({ where: { accountId: { in: memberships.map((m) => m.account.id) }, status: "canceled", activatedAt: { not: null } }, select: { accountId: true }, distinct: ["accountId"] })).map((s) => s.accountId),
  );
  const live = new Map(subscriptions.map((s) => [s.accountId, { status: s.status, packageKey: s.package.key, simulated: s.payments[0]?.simulated ?? false }]));
  const opens = (m: (typeof memberships)[number]) =>
    // The owner and admins open every workspace.
    m.role !== "member"
      ? m.account.workspaces
      : m.workspaces
          .map((access) => access.workspace)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map(({ id, accountId, name }) => ({ id, accountId, name }));
  const usage = new Map(await Promise.all(memberships.map(async (m) => [m.account.id, await usageOf(m.account.id)] as const)));
  return {
    user: { ...profile, emailSuppressed: suppressed > 0, recoveryRequestWaiting: recoveries > 0 },
    accounts: memberships.map((m) => ({
      id: m.account.id,
      role: m.role,
      billingCountry: m.account.billingCountry,
      currency: m.account.currency,
      deletionScheduledFor: dueAt.get(m.account.id) ?? null,
      workspaceNames: opens(m).map((w) => w.name),
      suspension: suspended.get(m.account.id) ?? null,
      region: regionForCountry(m.account.billingCountry),
      subscription: live.get(m.account.id) ?? null,
      ...planOf(live.get(m.account.id)?.status ?? null, trialOf.get(m.account.id) ?? null, now),
      usage: usage.get(m.account.id)!,
      planEnded: endedPlan(usage.get(m.account.id)!.plan, paidBefore.has(m.account.id), trialOf.has(m.account.id)),
    })),
    workspaces: memberships.flatMap((m) => (dueAt.has(m.account.id) ? [] : opens(m))),
  };
}

/** What ended, for an account with no plan. */
function endedPlan(plan: PlanSource, paidBefore: boolean, hadTrial: boolean): MeAccountDto["planEnded"] {
  if (plan !== "none") return null;
  return paidBefore ? "subscription" : hadTrial ? "trial" : null;
}

function planOf(status: SubscriptionStatus | null, trial: { endsAt: Date; replacedAt: Date | null } | null, now: Date): Pick<MeAccountDto, "plan" | "trialEndsAt"> {
  const plan = planSource(status, trial, now);
  return { plan, trialEndsAt: plan === "trial" && trial ? trial.endsAt : null };
}
