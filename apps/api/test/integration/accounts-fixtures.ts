import { PasswordHasher } from "@/modules/core/auth/auth.module";
import { newBrowser, type TestApp } from "./helpers";

/** The password every fixture user signs in with. */
export const PASSWORD = "test-password-123";

/** Customer accounts test data, straight into the database (members-and-workspaces, deleting-accounts-and-users). */
export function accountsFixtures(t: () => TestApp, options: { trial?: boolean } = {}) {
  /** A verified user. */
  async function user(email: string, name = "Test Person") {
    return t().prisma.user.create({
      data: { email, name, locale: "en", passwordHash: await t().app.get(PasswordHasher).hash(PASSWORD), createdAt: t().clock.now() },
    });
  }

  /**
   * An account with its owner, signed in, and the named workspaces. Reuses the owner's user if it
   * exists (a member elsewhere); the database refuses a user who already owns one. With `trial`, the
   * account has a year-long unlimited trial: for suites not about limits, which are always enforced.
   */
  async function account(ownerEmail = "owner-1@example.test", workspaceNames = ["Test Business 1", "Test Business 2"]) {
    const owner = (await t().prisma.user.findUnique({ where: { email: ownerEmail } })) ?? (await user(ownerEmail, "Test Owner"));
    const created = await t().prisma.account.create({ data: { billingCountry: "EG", currency: "EGP", createdAt: t().clock.now(), activatedAt: t().clock.now() } });
    const ownerMember = await t().prisma.accountMember.create({ data: { accountId: created.id, userId: owner.id, role: "owner", createdAt: t().clock.now() } });
    if (options.trial) {
      const now = t().clock.now();
      const unlimited = { users: { unlimited: true }, workspaces: { unlimited: true }, aiCredits: { unlimited: true }, storageMb: { unlimited: true } };
      await t().prisma.accountTrial.create({ data: { accountId: created.id, startsAt: now, endsAt: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000), days: 365, limits: unlimited } });
    }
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

  return { user, account, member };
}
