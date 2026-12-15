import { Credits } from "@/modules/core/entitlements/entitlements.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const DAY = 24 * 60 * 60 * 1000;
const limit = (max: number) => ({ unlimited: false, max });

/** docs/features/billing/gifts.md */
describe("Gifts from staff (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });
  let admin: Browser;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    await t.setFlag("customer_invites", true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
  });
  afterAll(() => t.app.close());

  /** An account on a trial of 2 people, 2 workspaces (both in use by the fixture's two workspaces), 100 credits and 1 MB. */
  async function account(ownerEmail?: string) {
    const a = await fx.account(ownerEmail);
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: limit(2), workspaces: limit(2), aiCredits: limit(100), storageMb: limit(1) } } });
    const now = t.clock.now();
    await t.prisma.creditBalance.create({ data: { accountId: a.accountId, monthly: 100, packs: 0, allowance: 100, anchorAt: now, nextResetAt: new Date(now.getTime() + 30 * DAY), updatedAt: now } });
    return a;
  }
  const gifts = (accountId: string) => `/v1/admin/customer-accounts/${accountId}/gifts`;
  const give = (accountId: string, body: Record<string, unknown>, status = 200) => admin.post(gifts(accountId), { reason: "Sorry for the outage", ...body }).expect(status);
  const usage = async (a: { browser: Browser; accountId: string }) => (await a.browser.get(`/v1/accounts/${a.accountId}/usage`).expect(200)).body.data;
  const row = (data: { features: Array<{ feature: string; limit: { max: number | null }; gifts: number }> }, feature: string) => data.features.find((item) => item.feature === feature)!;
  const addWorkspace = (a: { browser: Browser; accountId: string }, name: string) => a.browser.post(`/v1/accounts/${a.accountId}/workspaces`, { name });
  const giftEmails = async () => (await t.emails()).filter((email) => email.template === "gift_received");

  it("gives credits that never expire: in the ledger, kept through a monthly reset, and the owner is told", async () => {
    const a = await account();
    const view = (await give(a.accountId, { feature: "aiCredits", quantity: 500, message: "Thank you for your patience." })).body.data;
    expect(view.usage.credits).toMatchObject({ monthly: 100, packs: 500 });
    expect(view.gifts).toEqual([expect.objectContaining({ feature: "aiCredits", quantity: 500, reason: "Sorry for the outage", message: "Thank you for your patience.", givenByName: expect.any(String), revokedAt: null })]);

    const ledger = (await admin.get(`/v1/admin/customer-accounts/${a.accountId}/credit-ledger`).expect(200)).body.data.items;
    expect(ledger[0]).toMatchObject({ kind: "gifted", monthlyDelta: 0, packsDelta: 500, packsAfter: 500, detail: { giftId: view.gifts[0].id } });

    // The customer sees the gift and staff's words, never the reason.
    const seen = await usage(a);
    expect(seen.credits.packs).toBe(500);
    expect(seen.gifts).toEqual([{ id: view.gifts[0].id, feature: "aiCredits", quantity: 500, message: "Thank you for your patience.", givenAt: expect.any(String) }]);
    expect(JSON.stringify(seen)).not.toContain("outage");

    const emails = await giftEmails();
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: a.owner.email, params: { feature: "aiCredits", quantity: 500, message: "Thank you for your patience.", link: expect.stringContaining(`/accounts/${a.accountId}/billing`) } });

    const event = await t.prisma.auditEvent.findFirstOrThrow({ where: { action: "account.gift_given" } });
    expect(event).toMatchObject({ targetId: a.accountId, after: { giftId: view.gifts[0].id, feature: "aiCredits", quantity: 500, reason: "Sorry for the outage", withMessage: true } });
    expect(JSON.stringify(event)).not.toContain("patience");
  });

  it("gives workspaces, people and storage on top of the plan's limit, for good", async () => {
    const a = await account();
    expect((await addWorkspace(a, "Three").expect(403)).body.errorCode).toBe("limit_reached");

    await give(a.accountId, { feature: "workspaces", quantity: 1 });
    await give(a.accountId, { feature: "users", quantity: 3 });
    await give(a.accountId, { feature: "storageMb", quantity: 250 });
    await addWorkspace(a, "Three").expect(201);
    expect((await addWorkspace(a, "Four").expect(403)).body.details).toEqual(expect.arrayContaining([{ field: "max", rule: "3" }]));

    const seen = await usage(a);
    expect(row(seen, "workspaces")).toMatchObject({ limit: limit(3), gifts: 1, used: 3 });
    expect(row(seen, "users")).toMatchObject({ limit: limit(5), gifts: 3 });
    expect(row(seen, "storageMb")).toMatchObject({ limit: limit(251), gifts: 250 });
    expect(seen.storage.limitBytes).toBe(251 * 1024 * 1024);
    expect(seen.gifts).toHaveLength(3);
    // No message: the email still goes, with none.
    expect((await giftEmails()).map((email) => (email.params as { message: string | null }).message)).toEqual([null, null, null]);

    // Two gifts of the same thing add up.
    await give(a.accountId, { feature: "workspaces", quantity: 2 });
    expect(row(await usage(a), "workspaces")).toMatchObject({ limit: limit(5), gifts: 3 });
  });

  it("adds to an override too, and stays on an account with no plan", async () => {
    const a = await account();
    await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { limit: limit(4), reason: "Agency pilot" }).expect(200);
    await give(a.accountId, { feature: "workspaces", quantity: 1 });
    const during = await usage(a);
    expect(row(during, "workspaces")).toMatchObject({ limit: limit(5), gifts: 1 });

    // Past the trial there is no plan: people and workspaces stay as they were, override and gift included.
    t.clock.advance(400 * DAY);
    await a.browser.signInCustomer(a.owner.email);
    const seen = await usage(a);
    expect(seen.plan).toBe("none");
    expect(row(seen, "workspaces")).toMatchObject({ limit: limit(5), gifts: 1, used: 2, overridden: true });
    expect(row(seen, "users").limit).toEqual(row(during, "users").limit);
    expect(row(seen, "storageMb").limit).toEqual(limit(0));
    expect(seen.credits).toMatchObject({ monthly: 0, allowance: 0 });
    expect(seen.gifts).toHaveLength(1);
    await addWorkspace(a, "Three").expect(201);
    // Gifts to an account with no plan work at once: storage to fill, and credits to spend.
    await admin.signIn("test-admin-1");
    await give(a.accountId, { feature: "storageMb", quantity: 10 });
    expect((await usage(a)).storage).toMatchObject({ limitBytes: 10 * 1024 * 1024 });
    await give(a.accountId, { feature: "aiCredits", quantity: 50 });
    const hold = await t.app.get(Credits).hold(a.accountId, 30, "test");
    // The old trial's month is not spendable: all of it came from the gift.
    expect(hold).toMatchObject({ amount: 30, fromPacks: 30 });
    expect((await usage(a)).credits).toMatchObject({ monthly: 0, packs: 20 });
  });

  it("takes a gift back: the limit drops and nothing is deleted; credits leave only as far as they are left", async () => {
    const a = await account();
    const workspaces = (await give(a.accountId, { feature: "workspaces", quantity: 1 })).body.data.gifts[0];
    t.clock.advance(60_000);
    await addWorkspace(a, "Three").expect(201);
    const after = (await admin.post(`${gifts(a.accountId)}/${workspaces.id}/revoke`, { reason: "Given by mistake" }).expect(200)).body.data;
    t.clock.advance(60_000);
    expect(after.gifts[0]).toMatchObject({ id: workspaces.id, revokedAt: expect.any(String), revokedByName: expect.any(String), revokeReason: "Given by mistake", takenBack: null });
    // Three workspaces stay on a limit of two; a fourth is refused.
    expect(await t.prisma.workspace.count({ where: { accountId: a.accountId } })).toBe(3);
    expect(row(await usage(a), "workspaces")).toMatchObject({ limit: limit(2), gifts: 0, used: 3 });
    expect((await addWorkspace(a, "Four").expect(403)).body.errorCode).toBe("limit_reached");
    expect((await usage(a)).gifts).toEqual([]);

    // Credits: 500 given, 300 since used, so only 200 can be taken back.
    const credits = (await give(a.accountId, { feature: "aiCredits", quantity: 500 })).body.data.gifts[0];
    await t.prisma.creditBalance.update({ where: { accountId: a.accountId }, data: { packs: 200 } });
    t.clock.advance(60_000);
    const taken = (await admin.post(`${gifts(a.accountId)}/${credits.id}/revoke`, { reason: "Given by mistake" }).expect(200)).body.data;
    expect(taken.gifts[0]).toMatchObject({ id: credits.id, takenBack: 200 });
    expect(taken.usage.credits).toMatchObject({ monthly: 100, packs: 0 });
    const ledger = (await admin.get(`/v1/admin/customer-accounts/${a.accountId}/credit-ledger`).expect(200)).body.data.items;
    expect(ledger[0]).toMatchObject({ kind: "gift_removed", packsDelta: -200, packsAfter: 0, detail: { giftId: credits.id, given: 500, taken: 200 } });

    // Taking it back again changes nothing, and tells nobody.
    await admin.post(`${gifts(a.accountId)}/${credits.id}/revoke`, { reason: "Given by mistake" }).expect(200);
    expect(await t.prisma.auditEvent.count({ where: { action: "account.gift_revoked" } })).toBe(2);
    expect(await t.prisma.creditEntry.count({ where: { kind: "gift_removed" } })).toBe(1);
    expect(await giftEmails()).toHaveLength(2);
  });

  it("shows the notice once to each of the owner and admins, for gifts given since they joined", async () => {
    const a = await account();
    await give(a.accountId, { feature: "users", quantity: 3 });
    const notices = `/v1/accounts/${a.accountId}/gift-notices`;
    t.clock.advance(60_000);
    const adminMember = await fx.member(a.accountId, [a.workspaces[0]!.id], "admin-1@example.test", "admin");
    const plainMember = await fx.member(a.accountId, [a.workspaces[0]!.id], "member-1@example.test", "member");
    t.clock.advance(60_000);
    const credits = (await give(a.accountId, { feature: "aiCredits", quantity: 500, message: "Enjoy." })).body.data.gifts.find((gift: { feature: string }) => gift.feature === "aiCredits");

    // The owner has both to see; the admin only the one given after they joined; a member none.
    const owners = (await a.browser.get(notices).expect(200)).body.data.gifts;
    expect(owners.map((gift: { feature: string }) => gift.feature)).toEqual(["users", "aiCredits"]);
    expect(owners[1]).toEqual({ id: credits.id, feature: "aiCredits", quantity: 500, message: "Enjoy.", givenAt: expect.any(String) });
    expect((await adminMember.browser.get(notices).expect(200)).body.data.gifts.map((gift: { id: string }) => gift.id)).toEqual([credits.id]);
    await plainMember.browser.get(notices).expect(403);

    // Seen by the owner: not shown to them again, still shown to the admin.
    await a.browser.post(`${notices}/seen`).expect(204);
    await a.browser.post(`${notices}/seen`).expect(204);
    expect((await a.browser.get(notices).expect(200)).body.data.gifts).toEqual([]);
    expect((await adminMember.browser.get(notices).expect(200)).body.data.gifts).toHaveLength(1);

    // A gift taken back is not announced.
    await admin.post(`${gifts(a.accountId)}/${credits.id}/revoke`, { reason: "Given by mistake" }).expect(200);
    expect((await adminMember.browser.get(notices).expect(200)).body.data.gifts).toEqual([]);
    // Another account's notices are not this person's to read.
    const other = await fx.account("owner-2@example.test");
    await a.browser.get(`/v1/accounts/${other.accountId}/gift-notices`).expect(404);
  });

  it("refuses a gift that is not one: by field", async () => {
    const a = await account();
    const fields = async (body: Record<string, unknown>) => ((await give(a.accountId, body, 400)).body.details as Array<{ field: string }>).map((detail) => detail.field);
    expect(await fields({ feature: "seats", quantity: 1 })).toEqual(["feature"]);
    expect(await fields({ feature: "users", quantity: 0 })).toEqual(["quantity"]);
    expect(await fields({ feature: "users", quantity: 1.5 })).toEqual(["quantity"]);
    expect(await fields({ feature: "users", quantity: 1, reason: "x" })).toEqual(["reason"]);
    expect(await fields({ feature: "users", quantity: 1, message: "m".repeat(501) })).toEqual(["message"]);
    expect(await t.prisma.accountGift.count()).toBe(0);

    await give("7a3c1f0e-0000-4000-8000-000000000001", { feature: "users", quantity: 1 }, 404);
    const other = await account("owner-2@example.test");
    const gift = (await give(other.accountId, { feature: "users", quantity: 1 })).body.data.gifts[0];
    // A gift is taken back on its own account only.
    await admin.post(`${gifts(a.accountId)}/${gift.id}/revoke`, { reason: "Wrong account" }).expect(404);
  });

  it("refuses a gift of what the account has without limit, from its plan or an override", async () => {
    const a = await account();
    await admin.put(`/v1/admin/customer-accounts/${a.accountId}/overrides/workspaces`, { limit: { unlimited: true, max: null }, reason: "Agency pilot" }).expect(200);
    await t.prisma.accountTrial.update({ where: { accountId: a.accountId }, data: { limits: { users: limit(2), workspaces: limit(2), aiCredits: { unlimited: true }, storageMb: limit(1) } } });
    for (const feature of ["workspaces", "aiCredits"]) {
      expect((await give(a.accountId, { feature, quantity: 1 }, 400)).body.details).toEqual([{ field: "feature", rule: "unlimited" }]);
    }
    expect(await t.prisma.accountGift.count()).toBe(0);
    expect(await t.prisma.creditEntry.count({ where: { kind: "gifted" } })).toBe(0);
    // What is limited can still be given.
    await give(a.accountId, { feature: "users", quantity: 1 });
  });

  it("is for staff admins only", async () => {
    const a = await account();
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    await editor.post(gifts(a.accountId), { feature: "aiCredits", quantity: 100, reason: "Test reason" }).expect(403);
    await a.browser.post(gifts(a.accountId), { feature: "aiCredits", quantity: 100, reason: "Test reason" }).expect(401);
    expect(await t.prisma.accountGift.count()).toBe(0);
  });

  it("goes with the account when it is deleted", async () => {
    const a = await account();
    await give(a.accountId, { feature: "users", quantity: 1 });
    await t.prisma.account.delete({ where: { id: a.accountId } });
    expect(await t.prisma.accountGift.count()).toBe(0);
  });
});
