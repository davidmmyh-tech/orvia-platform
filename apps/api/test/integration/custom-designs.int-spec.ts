import sharp from "sharp";
import { templates } from "@orvistra/templates";
import { DesignUpkeep } from "@/modules/core/designs/designs.module";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

type Browser = Awaited<ReturnType<typeof newBrowser>>;
const picture = () => sharp({ create: { width: 800, height: 600, channels: 4, background: { r: 20, g: 90, b: 160, alpha: 1 } } }).png().toBuffer();
/** No template made for one merchant ships yet: Horizon stands in for one while these tests run. */
const PRIVATE = "horizon";
const asPrivate = (on: boolean) => {
  const definition = templates[PRIVATE] as { private?: true };
  if (on) definition.private = true;
  else delete definition.private;
};

/** docs/features/sites/custom-designs.md */
describe("Custom designs (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { plan: true });
  let staff: Browser;

  beforeAll(async () => {
    t = await createTestApp();
    asPrivate(true);
  });
  beforeEach(async () => {
    await t.reset();
    for (const flag of ["sites", "custom_designs", "brand_assets"]) await t.setFlag(flag, true);
    await t.createStaff({ username: "test-admin-1", role: "admin" });
    staff = await newBrowser(t);
    await staff.signIn("test-admin-1");
  });
  afterAll(async () => {
    asPrivate(false);
    await t.app.close();
  });

  async function store(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { slug, languages: ["en"], defaultLanguage: "en" }).expect(200);
    return { ...a, workspaceId, base: `/v1/workspaces/${workspaceId}/design-requests` };
  }

  async function send(s: Awaited<ReturnType<typeof store>>) {
    const { pictureId } = (await s.browser.upload(`${s.base}/pictures`, {}, { bytes: await picture(), name: "ref.png" }).expect(201)).body.data;
    const body = {
      pages: ["home", "product"],
      notes: "A calm shop for handmade bags.",
      references: [
        { url: "https://example.com/inspiration", note: "The large pictures." },
        { pictureId, note: "These colours." },
      ],
    };
    const request = (await s.browser.post(s.base, body).expect(201)).body.data;
    return { request, pictureId: pictureId as string };
  }

  const setPrice = async (price: number | null) => {
    const { revision } = (await staff.get("/v1/admin/designs/settings").expect(200)).body.data;
    return staff.put("/v1/admin/designs/settings/price", { price, revision }).expect(200);
  };

  it("takes a request with its references, one per store, from the owner and admins only", async () => {
    const s = await store();
    const { request, pictureId } = await send(s);
    expect(request).toMatchObject({ status: "submitted", pages: ["home", "product"], canCancel: true, canAskChanges: false });
    expect(request.references).toEqual([
      expect.objectContaining({ round: 0, url: "https://example.com/inspiration", pictureId: null }),
      expect.objectContaining({ round: 0, url: null, pictureId, pictureRemoved: false }),
    ]);
    // Kept apart from the workspace's files: never listed, never counted.
    const files = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/files`).expect(200)).body.data;
    expect(files.items.map((f: { id: string }) => f.id)).not.toContain(pictureId);
    expect((await t.prisma.workspace.findUniqueOrThrow({ where: { id: s.workspaceId } })).storageBytes).toBe(0n);
    await s.browser.get(`${s.base}/${request.id}/pictures/${pictureId}?variant=thumbnail`).expect(200);

    expect((await s.browser.post(s.base, { pages: [], notes: "", references: [{ url: "https://example.com", note: "x" }] }).expect(409)).body.errorCode).toBe("design_request_open");
    const bad = await s.browser.post(s.base, { pages: [], notes: "", references: [{ url: "javascript:alert(1)", note: "x" }] }).expect(400);
    expect(bad.body.details).toEqual([{ field: "references[0].url", rule: "invalid" }]);

    const m = await fx.member(s.accountId, [s.workspaceId]);
    expect((await m.browser.get(s.base).expect(403)).body.errorCode).toBe("forbidden");
    const audit = await t.prisma.auditEvent.findFirst({ where: { action: "design_request.submitted", targetId: request.id } });
    expect(audit).not.toBeNull();
  });

  it("takes no new request with the flag off, and goes on with those sent", async () => {
    const s = await store();
    const { request } = await send(s);
    await t.setFlag("custom_designs", false);
    const list = (await s.browser.get(s.base).expect(200)).body.data;
    expect(list).toMatchObject({ open: false, requests: [expect.objectContaining({ id: request.id })] });
    await s.browser.post(`${s.base}/${request.id}/cancel`).expect(200);
    expect((await s.browser.post(s.base, { pages: [], notes: "", references: [{ url: "https://example.com", note: "x" }] }).expect(403)).body.errorCode).toBe("designs_closed");
  });

  it("is accepted at a price and paid, then released, changed once and delivered when the store switches", async () => {
    const s = await store();
    const { request } = await send(s);
    const accept = `/v1/admin/design-requests/${request.id}/accept`;
    expect((await staff.post(accept, {}).expect(400)).body.details).toEqual([{ field: "price", rule: "required" }]);
    await setPrice(500_000);
    expect((await staff.post(accept, { price: 700_000 }).expect(400)).body.details).toEqual([{ field: "reason", rule: "required" }]);
    await staff.post(`/v1/admin/design-requests/${request.id}/review`).expect(200);
    const accepted = (await staff.post(accept, {}).expect(200)).body.data;
    expect(accepted).toMatchObject({ status: "awaiting_payment", price: 500_000, paidWith: "payment" });
    expect((await t.emails()).some((e) => e.template === "design_accepted" && (e.params as { amount: number }).amount === 500_000)).toBe(true);

    // The simulator confirms at once: work starts.
    const paid = (await s.browser.post(`${s.base}/${request.id}/pay`, { purchaseKey: "6f1c1b0e-1d2a-4c3b-9a8e-1f2d3c4b5a69" }).expect(200)).body.data;
    expect(paid).toMatchObject({ status: "succeeded", request: { status: "in_progress", canCancel: false } });
    expect(await t.prisma.payment.findUniqueOrThrow({ where: { id: paid.paymentId } })).toMatchObject({ purpose: "custom_design", amount: 500_000, status: "succeeded" });

    // Another account cannot choose the design, before or after.
    const other = await store("owner-2@example.test", "test-store-2");
    const keysOf = async (b: Browser, workspaceId: string) => ((await b.get(`/v1/workspaces/${workspaceId}/store/site/templates`).expect(200)).body.data.templates as { key: string }[]).map((x) => x.key);
    expect(await keysOf(s.browser, s.workspaceId)).not.toContain(PRIVATE);

    const release = `/v1/admin/design-requests/${request.id}/release`;
    expect((await staff.post(release, { templateKey: "essential" }).expect(400)).body.details).toEqual([{ field: "templateKey", rule: "not_private" }]);
    expect((await staff.post(release, { templateKey: PRIVATE }).expect(200)).body.data).toMatchObject({ status: "ready", templateKey: PRIVATE });
    const offered = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/store/site/templates`).expect(200)).body.data.templates as { key: string; demo: string | null }[];
    expect(offered.find((x) => x.key === PRIVATE)).toMatchObject({ demo: null });
    expect(await keysOf(other.browser, other.workspaceId)).not.toContain(PRIVATE);
    const refused = await other.browser.put(`/v1/workspaces/${other.workspaceId}/store/site/templates/current`, { template: PRIVATE }).expect(400);
    expect(refused.body.details).toEqual([{ field: "template", rule: "not_choosable" }]);

    // One round of changes, and no more.
    const changes = `${s.base}/${request.id}/changes`;
    expect((await s.browser.post(changes, { changes: "A larger logo, please.", references: [] }).expect(200)).body.data).toMatchObject({ status: "changes_requested", canAskChanges: false });
    await staff.post(release, { templateKey: PRIVATE }).expect(200);
    expect((await s.browser.post(changes, { changes: "And another thing.", references: [] }).expect(409)).body.errorCode).toBe("design_changes_used");

    await s.browser.put(`/v1/workspaces/${s.workspaceId}/store/site/templates/current`, { template: PRIVATE }).expect(200);
    expect((await s.browser.get(`${s.base}/${request.id}`).expect(200)).body.data).toMatchObject({ status: "delivered" });
  });

  it("spends a free design a gift gave, and gives it back when the request is declined", async () => {
    const s = await store();
    await staff.post(`/v1/admin/customer-accounts/${s.accountId}/gifts`, { feature: "customDesigns", quantity: 1, reason: "Thank you for waiting" }).expect(200);
    expect((await s.browser.get(s.base).expect(200)).body.data.freeDesigns).toBe(1);
    expect((await t.emails()).some((e) => e.template === "gift_received" && (e.params as { feature: string }).feature === "customDesigns")).toBe(true);

    const { request } = await send(s);
    const accepted = (await staff.post(`/v1/admin/design-requests/${request.id}/accept`, { price: 400_000, reason: "A smaller store" }).expect(200)).body.data;
    expect(accepted).toMatchObject({ status: "in_progress", paidWith: "free", freeDesignsLeft: 0 });
    expect((await s.browser.get(`${s.base}/${request.id}`).expect(200)).body.data).toMatchObject({ price: null, canCancel: false });
    expect(await t.prisma.payment.count({ where: { purpose: "custom_design" } })).toBe(0);

    // A second store's request in the same account has none left.
    const second = await t.prisma.workspace.create({ data: { accountId: s.accountId, name: "Test Business 2", createdAt: t.clock.now() } });
    const decline = await t.prisma.designRequest.create({ data: { accountId: s.accountId, workspaceId: second.id, status: "submitted", statusSince: t.clock.now(), pages: [], notes: "", createdAt: t.clock.now() } });
    await staff.post(`/v1/admin/design-requests/${decline.id}/decline`, { reason: "Essential with its settings does this." }).expect(200);
    expect((await t.emails()).some((e) => e.template === "design_declined")).toBe(true);
    expect((await s.browser.get(s.base).expect(200)).body.data.freeDesigns).toBe(0);
  });

  it("gives a package's free designs once per account", async () => {
    const s = await store();
    const firstVersion = { periods: { some: { subscription: { accountId: s.accountId } } } };
    await t.prisma.packageVersion.updateMany({ where: firstVersion, data: { customDesigns: 1 } });
    expect((await s.browser.get(s.base).expect(200)).body.data.freeDesigns).toBe(1);
    // A later package that includes more gives none: only the first one that included any counts.
    await fx.endPlan(s.accountId);
    t.clock.advance(1000);
    const next = await fx.subscribe(s.accountId);
    await t.prisma.packageVersion.updateMany({ where: { periods: { some: { subscriptionId: next.id } } }, data: { customDesigns: 3 } });
    expect((await s.browser.get(s.base).expect(200)).body.data.freeDesigns).toBe(1);
  });

  it("cancels an accepted request unpaid for 7 days, and deletes its pictures 30 days after it ends", async () => {
    const s = await store();
    const { request, pictureId } = await send(s);
    await setPrice(500_000);
    await staff.post(`/v1/admin/design-requests/${request.id}/accept`, {}).expect(200);
    const upkeep = t.app.get(DesignUpkeep);
    t.clock.advance(7 * 24 * 60 * 60 * 1000);
    expect(await upkeep.runTimers()).toEqual({ cancelled: 1, delivered: 0 });
    await s.browser.signInCustomer("owner-1@example.test");
    expect((await s.browser.get(`${s.base}/${request.id}`).expect(200)).body.data.status).toBe("cancelled");

    expect(await upkeep.countPicturesDue()).toBe(0);
    t.clock.advance(30 * 24 * 60 * 60 * 1000);
    expect(await upkeep.removeDuePictures(() => false)).toEqual({ removed: 1, moreLeft: false });
    await s.browser.signInCustomer("owner-1@example.test");
    expect(await t.prisma.workspaceFile.count({ where: { id: pictureId } })).toBe(0);
    const after = (await s.browser.get(`${s.base}/${request.id}`).expect(200)).body.data;
    expect(after.references[1]).toMatchObject({ pictureId: null, pictureRemoved: true, note: "These colours." });
  });

  it("lets staff grant and take back a private template by hand, a store using it keeping it", async () => {
    const s = await store();
    const grants = `/v1/admin/customer-accounts/${s.accountId}/template-grants`;
    expect((await staff.put(`${grants}/essential`).expect(400)).body.details).toEqual([{ field: "template", rule: "not_private" }]);
    expect((await staff.put(`${grants}/${PRIVATE}`).expect(200)).body.data).toMatchObject({ grants: [expect.objectContaining({ templateKey: PRIVATE, storesUsing: 0 })], privateTemplates: [PRIVATE] });
    await s.browser.put(`/v1/workspaces/${s.workspaceId}/store/site/templates/current`, { template: PRIVATE }).expect(200);
    await staff.delete(`${grants}/${PRIVATE}`, { reason: "Given by mistake" }).expect(200);
    const after = (await s.browser.get(`/v1/workspaces/${s.workspaceId}/store/site/templates`).expect(200)).body.data;
    expect(after.current).toBe(PRIVATE);
    expect(await t.prisma.auditEvent.count({ where: { action: { in: ["template.granted", "template.grant_revoked"] } } })).toBe(2);
  });
});
