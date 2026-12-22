import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { PasswordHasher } from "@/modules/core/auth/auth.module";
import { newBrowser, type TestApp } from "./helpers";

/** The password every fixture user signs in with. */
export const PASSWORD = "test-password-123";

/** Every limit unlimited: what `plan` gives, for suites not about limits. */
export const UNLIMITED = { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: true }, storageMb: { unlimited: true } };

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/** Customer accounts test data, straight into the database (members-and-workspaces, deleting-accounts-and-users). */
export function accountsFixtures(t: () => TestApp, options: { plan?: boolean } = {}) {
  /** A verified user. */
  async function user(email: string, name = "Test Person") {
    return t().prisma.user.create({
      data: { email, name, locale: "en", passwordHash: await t().app.get(PasswordHasher).hash(PASSWORD), createdAt: t().clock.now() },
    });
  }

  /**
   * A paying subscription for the account, written straight to the database: active, one paid
   * period of a year from now with these limits (unlimited by default) and the marketing team.
   * Limits are always enforced, so suites not about them use this (`plan: true`).
   */
  async function subscribe(accountId: string, plan: { limits?: Prisma.InputJsonValue; includesMarketing?: boolean; websitesCovered?: number } = {}) {
    const now = t().clock.now();
    const limits = plan.limits ?? UNLIMITED;
    const name = { en: "Test Plan", ar: "باقة الاختبار" };
    const pkg = await t().prisma.package.create({
      data: {
        key: `test-plan-${randomUUID()}`,
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name, description: { en: "A test package.", ar: "باقة اختبار." }, limits, createdAt: now, prices: { create: [{ period: "month_12", amount: 100_000, currency: "EGP" }] } } },
      },
      include: { versions: true },
    });
    const version = pkg.versions[0]!;
    const endsAt = new Date(now.getTime() + YEAR_MS);
    const subscription = await t().prisma.subscription.create({
      data: { accountId, status: "active", packageId: pkg.id, period: "month_12", periodEndsAt: endsAt, startKey: randomUUID(), createdAt: now, activatedAt: now },
    });
    const payment = await t().prisma.payment.create({
      data: { accountId, subscriptionId: subscription.id, kind: "charge", purpose: "subscription_start", provider: "simulated", amount: 100_000, currency: "EGP", status: "succeeded", packageVersionId: version.id, billingPeriod: "month_12", simulated: true, createdAt: now, settledAt: now },
    });
    await t().prisma.subscriptionPeriod.create({
      data: {
        subscriptionId: subscription.id,
        number: 1,
        startsAt: now,
        endsAt,
        packageVersionId: version.id,
        period: "month_12",
        currency: "EGP",
        amount: 100_000,
        name,
        limits,
        rolloverEnabled: false,
        rolloverCap: null,
        websitesCovered: plan.websitesCovered ?? 0,
        includesMarketing: plan.includesMarketing ?? true,
        paymentId: payment.id,
      },
    });
    return subscription;
  }

  /** Replaces the limits of the account's current paid period. */
  async function setPlanLimits(accountId: string, limits: Prisma.InputJsonValue) {
    await t().prisma.subscriptionPeriod.updateMany({ where: { subscription: { accountId, status: { in: ["active", "past_due"] } } }, data: { limits } });
  }

  /** The account's plan ends (or every account's, with no id): its subscription is canceled, nothing else changes. */
  async function endPlan(accountId?: string) {
    await t().prisma.subscription.updateMany({ where: { ...(accountId ? { accountId } : {}), status: { in: ["active", "past_due"] } }, data: { status: "canceled", canceledAt: t().clock.now(), endReason: "renewal_unpaid" } });
  }

  /**
   * An account with its owner, signed in, and the named workspaces. Reuses the owner's user if it
   * exists (a member elsewhere); the database refuses a user who already owns one. With `plan`, the
   * account pays for an unlimited plan (`subscribe`); without, it is the free account.
   */
  async function account(ownerEmail = "owner-1@example.test", workspaceNames = ["Test Business 1", "Test Business 2"]) {
    const owner = (await t().prisma.user.findUnique({ where: { email: ownerEmail } })) ?? (await user(ownerEmail, "Test Owner"));
    const created = await t().prisma.account.create({ data: { createdAt: t().clock.now(), activatedAt: t().clock.now() } });
    const ownerMember = await t().prisma.accountMember.create({ data: { accountId: created.id, userId: owner.id, role: "owner", createdAt: t().clock.now() } });
    if (options.plan) await subscribe(created.id);
    const workspaces = [];
    for (const name of workspaceNames) {
      t().clock.advance(1000);
      workspaces.push(await t().prisma.workspace.create({ data: { accountId: created.id, name, createdAt: t().clock.now() } }));
    }
    const browser = await newBrowser(t());
    if ((await browser.signInCustomer(ownerEmail)).status !== 204) throw new Error("fixture owner could not sign in");
    return { accountId: created.id, owner, ownerMember, workspaces, browser };
  }

  /**
   * Someone in the account, signed in: a member with access to the given workspaces, or an admin
   * (who opens all, so has none). Reuses the user if it exists.
   */
  async function member(accountId: string, workspaceIds: string[], email = "member-1@example.test", role: "admin" | "member" = "member") {
    const person = (await t().prisma.user.findUnique({ where: { email } })) ?? (await user(email, role === "admin" ? "Test Admin" : "Test Member"));
    const row = await t().prisma.accountMember.create({ data: { accountId, userId: person.id, role, createdAt: t().clock.now() } });
    if (role === "admin") workspaceIds = [];
    await t().prisma.workspaceAccess.createMany({ data: workspaceIds.map((workspaceId) => ({ memberId: row.id, workspaceId })) });
    const browser = await newBrowser(t());
    if ((await browser.signInCustomer(email)).status !== 204) throw new Error("fixture member could not sign in");
    return { memberId: row.id, userId: person.id, browser };
  }

  return { user, account, member, subscribe, setPlanLimits, endPlan };
}
