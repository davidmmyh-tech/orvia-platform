import { randomUUID } from "node:crypto";
import { Outbox, OutboxFailure } from "@/modules/core/outbox/outbox.module";
import { SitesCache, StoreChanges, StorePictureRequests } from "@/modules/core/sites/sites.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";
import { writePolicies } from "./store-fixtures";

type Browser = Awaited<ReturnType<typeof newBrowser>>;

const STARTER = { users: { unlimited: false, max: 3 }, workspaces: { unlimited: false, max: 2 }, aiCredits: { unlimited: false, max: 500 }, storageMb: { unlimited: false, max: 1024 } };
const FACTS = { slug: "test-store-1", country: "EG", languages: ["en"], defaultLanguage: "en" };
/** Past the time a fresh row is left to the API, and past any wait between tries. */
const LATER = 2 * 60 * 60_000;

/** docs/features/outbox.md */
describe("The outbox (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t);
  let admin: Browser;
  let clear: jest.SpyInstance;
  let pictures: jest.SpyInstance;

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["customer_subscriptions", "sites", "storefront"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    clear = jest.spyOn(t.app.get(SitesCache), "clear").mockResolvedValue(undefined);
    pictures = jest.spyOn(t.app.get(StorePictureRequests), "queue").mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.app.close());

  const path = (workspaceId: string, rest = "") => `/v1/workspaces/${workspaceId}/store${rest}`;
  const rows = () => t.prisma.outboxMessage.findMany({ orderBy: { createdAt: "asc" } });

  /** A subscribed account whose first workspace has a store ready to publish. */
  async function ready() {
    const a = await fx.account("owner-1@example.test", ["Test Business 1"]);
    const now = t.clock.now();
    const pkg = await t.prisma.package.create({
      data: {
        key: "starter",
        status: "active",
        sortOrder: 1,
        card: {},
        createdAt: now,
        publishedAt: now,
        versions: { create: { version: 1, name: { en: "Test Starter", ar: "باقة الاختبار" }, description: { en: "A test package.", ar: "باقة اختبار." }, limits: STARTER, createdAt: now, prices: { create: [{ region: "egypt", period: "month_1", amount: 34900, currency: "EGP" }] } } },
      },
    });
    await a.browser.post(`/v1/accounts/${a.accountId}/subscription`, { packageId: pkg.id, period: "month_1", startKey: randomUUID() }).expect(201);
    const first = a.workspaces[0]!.id;
    const store = (await a.browser.put(path(first), FACTS).expect(200)).body.data;
    await admin.put(`/v1/admin/customer-accounts/${a.accountId}/websites/${first}`, { given: true, reason: "Testing a store before launch" }).expect(200);
    await writePolicies(t.prisma, store.id as string);
    return { a, first, storeId: store.id as string };
  }

  it("writes what a change owes with the change, and sends it right after the commit", async () => {
    const { a, first, storeId } = await ready();
    await a.browser.post(path(first, "/publish"), {}).expect(200);
    const [row] = await rows();
    expect(row).toMatchObject({ kind: "store.changed", payload: { storeId, slugs: ["test-store-1"], pictures: true }, attempts: 0 });
    expect(row!.sentAt).not.toBeNull();
    expect(clear).toHaveBeenCalledWith(storeId, ["test-store-1"]);
    expect(pictures).toHaveBeenCalledWith(storeId);
    // Sent: the worker sends nothing again.
    t.clock.advance(LATER);
    expect(await t.app.get(Outbox).drain()).toBe(0);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("loses nothing when the process stops between the commit and the send", async () => {
    const { storeId } = await ready();
    const changes = t.app.get(StoreChanges);
    // The change commits with its row; the process ends before it sends it.
    await t.prisma.$transaction(async (tx) => {
      await tx.store.update({ where: { id: storeId }, data: { updatedAt: t.clock.now() } });
      await changes.write(tx, storeId, { slugs: ["test-store-1", "test-store-old"] });
    });
    // A transaction that is rolled back leaves no row.
    await expect(
      t.prisma.$transaction(async (tx) => {
        await changes.write(tx, storeId, { slugs: ["never"] });
        throw new Error("rolled back");
      }),
    ).rejects.toThrow("rolled back");
    expect(await rows()).toHaveLength(1);

    const outbox = t.app.get(Outbox);
    // Left to the API for a moment, then the worker sends it.
    expect(await outbox.drain()).toBe(0);
    t.clock.advance(LATER);
    expect(await outbox.drain()).toBe(1);
    expect(clear).toHaveBeenCalledWith(storeId, ["test-store-1", "test-store-old"]);
    expect(pictures).not.toHaveBeenCalled();
    expect((await rows())[0]!.sentAt).not.toBeNull();
  });

  it("never sends one row twice at the same time", async () => {
    const { storeId } = await ready();
    await t.app.get(StoreChanges).write(t.prisma, storeId, { slugs: ["test-store-1"] });
    t.clock.advance(LATER);
    const outbox = t.app.get(Outbox);
    const sent = await Promise.all([outbox.drain(), outbox.drain(), outbox.drain()]);
    expect(sent.reduce((sum, n) => sum + n, 0)).toBe(1);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("tries a failed send again, and shows it to staff when it keeps failing; staff retry it", async () => {
    const { a, first, storeId } = await ready();
    clear.mockRejectedValue(new OutboxFailure("sites_status_503"));
    // The change is saved whatever the sites app answers.
    await a.browser.post(path(first, "/publish"), {}).expect(200);
    let [row] = await rows();
    expect(row).toMatchObject({ attempts: 1, lastError: "sites_status_503", sentAt: null, failedAt: null });
    // Not before its wait.
    const outbox = t.app.get(Outbox);
    expect(await outbox.drain()).toBe(0);
    expect(clear).toHaveBeenCalledTimes(1);
    for (let tried = 2; tried <= 10; tried += 1) {
      t.clock.advance(LATER);
      await outbox.drain();
    }
    [row] = await rows();
    expect(row).toMatchObject({ attempts: 10, sentAt: null });
    expect(row!.failedAt).not.toBeNull();
    // Stopped: no more tries.
    t.clock.advance(LATER);
    await outbox.drain();
    expect(clear).toHaveBeenCalledTimes(10);

    const seen = (await admin.get("/v1/admin/monitoring/outbox").expect(200)).body.data;
    expect(seen.numbers).toEqual({ waiting: 0, failed: 1, oldestWaitingAt: null });
    expect(seen.failed).toEqual([expect.objectContaining({ id: row!.id, kind: "store.changed", attempts: 10, lastError: "sites_status_503", payload: { storeId, slugs: ["test-store-1"], pictures: true } })]);

    // The sites app is back: staff try it again, and it is sent at once.
    clear.mockResolvedValue(undefined);
    await admin.post(`/v1/admin/monitoring/outbox/${row!.id}/retry`, {}).expect(204);
    expect((await rows())[0]!.sentAt).not.toBeNull();
    expect(await t.prisma.auditEvent.count({ where: { action: "outbox.retried", targetId: row!.id } })).toBe(1);
    // Only a row that stopped.
    await admin.post(`/v1/admin/monitoring/outbox/${row!.id}/retry`, {}).expect(409);
    await admin.post(`/v1/admin/monitoring/outbox/${randomUUID()}/retry`, {}).expect(404);
  });

  it("lets staff give up on a row that stopped, and only an admin sees or touches the outbox", async () => {
    const { storeId } = await ready();
    const id = await t.app.get(StoreChanges).write(t.prisma, storeId, { slugs: ["test-store-1"] });
    await t.prisma.outboxMessage.update({ where: { id }, data: { attempts: 10, failedAt: t.clock.now(), lastError: "sites_unreachable" } });

    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    await editor.get("/v1/admin/monitoring/outbox").expect(403);
    await editor.post(`/v1/admin/monitoring/outbox/${id}/discard`, {}).expect(403);

    await admin.post(`/v1/admin/monitoring/outbox/${id}/discard`, {}).expect(204);
    expect(await rows()).toHaveLength(0);
    expect(await t.prisma.auditEvent.count({ where: { action: "outbox.discarded", targetId: id } })).toBe(1);
    expect(clear).not.toHaveBeenCalled();
  });

  it("follows a catalog change on a public store", async () => {
    const { a, first, storeId } = await ready();
    await a.browser.post(path(first, "/publish"), {}).expect(200);
    await a.browser.post(`/v1/workspaces/${first}/catalog/categories`, { name: { en: "Test bags", ar: "" } }).expect(201);
    const all = await rows();
    expect(all).toHaveLength(2);
    expect(all[1]).toMatchObject({ kind: "store.changed", payload: { storeId, slugs: ["test-store-1"], pictures: true } });
    expect(all[1]!.sentAt).not.toBeNull();
  });
});
