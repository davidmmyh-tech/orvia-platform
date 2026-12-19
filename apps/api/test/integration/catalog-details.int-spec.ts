import sharp from "sharp";
import { accountsFixtures } from "./accounts-fixtures";
import { createTestApp, newBrowser, type TestApp } from "./helpers";

const FACTS = { slug: "test-store-1", country: "EG", languages: ["en", "ar"], defaultLanguage: "en" };
const png = () => sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 10, g: 120, b: 200, alpha: 1 } } }).png().toBuffer();
const text = (en: string, ar = "") => ({ en, ar });
const words = (value: string, marks?: object[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const p = (...content: object[]) => ({ type: "paragraph", content });
const doc = (...content: object[]) => ({ type: "doc", content });

/** docs/features/commerce/catalog.md */
describe("A product's specs, buyer fields and formatted sections (integration)", () => {
  let t: TestApp;
  const fx = accountsFixtures(() => t, { trial: true });

  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(async () => {
    await t.reset();
    await t.setBaseStorage(0);
    for (const flag of ["sites", "brand_assets", "workspace_brief"]) await t.setFlag(flag, true);
  });
  afterAll(() => t.app.close());

  async function store(email = "owner-1@example.test", slug = "test-store-1") {
    const a = await fx.account(email, ["Test Business 1"]);
    const workspaceId = a.workspaces[0]!.id;
    await a.browser.put(`/v1/workspaces/${workspaceId}/store`, { ...FACTS, slug }).expect(200);
    const base = `/v1/workspaces/${workspaceId}/catalog`;
    await a.browser.put(base, { currency: "EGP" }).expect(200);
    const product = (await a.browser.post(`${base}/products`, { title: { en: "Test product 1" } }).expect(201)).body.data;
    return { ...a, workspaceId, base, product, at: `${base}/products/${product.id as string}` };
  }
  const rules = (body: { details?: Array<{ field: string; rule: string }> }) => (body.details ?? []).map((detail) => `${detail.field}:${detail.rule}`);

  describe("specs", () => {
    it("are defined once per store, each a text, a number or a choice, in the merchant's order", async () => {
      const s = await store();
      const add = async (body: object, status = 201) => (await s.browser.post(`${s.base}/specs`, body).expect(status)).body;
      const material = (await add({ name: text("Material", "الخامة"), type: "text" })).data;
      const weight = (await add({ name: text("Weight"), type: "number" })).data;
      const fit = (await add({ name: text("Fit"), type: "choice", filterable: true, choices: [{ label: text("Slim") }, { label: text("Loose") }] })).data;
      expect(material).toEqual({ id: expect.any(String), name: text("Material", "الخامة"), type: "text", choices: [], filterable: false });
      expect(fit).toMatchObject({ type: "choice", filterable: true, choices: [{ id: expect.any(String), label: text("Slim") }, { id: expect.any(String), label: text("Loose") }] });

      expect(rules(await add({ name: text(""), type: "text" }, 400))).toEqual(["name:required"]);
      expect(rules(await add({ name: text("No type") }, 400))).toEqual(["type:required"]);
      expect(rules(await add({ name: text("Colour"), type: "choice" }, 400))).toEqual(["choices:empty"]);
      expect(rules(await add({ name: text("Colour"), type: "choice", choices: [{ label: text("") }] }, 400))).toEqual(["choices.0.label:required"]);
      expect(rules(await add({ name: text("Length"), type: "number", filterable: true }, 400))).toEqual(["filterable:only_a_choice"]);
      expect(rules(await add({ name: text("Length"), type: "number", choices: [{ label: text("x") }] }, 400))).toEqual(["choices:only_a_choice"]);

      const ordered = (await s.browser.put(`${s.base}/specs/order`, { ids: [fit.id, material.id, weight.id] }).expect(200)).body.data;
      expect(ordered.map((spec: { id: string }) => spec.id)).toEqual([fit.id, material.id, weight.id]);
      expect(rules((await s.browser.put(`${s.base}/specs/order`, { ids: [fit.id] }).expect(400)).body)).toEqual(["ids:every_spec_once"]);

      // A choice keeps its id through a rename; a spec keeps its type.
      const renamed = (await s.browser.patch(`${s.base}/specs/${fit.id}`, { name: { ar: "القصّة" }, choices: [{ id: fit.choices[0].id, label: { en: "Slim fit" } }, { label: text("Regular") }] }).expect(200)).body.data;
      expect(renamed).toMatchObject({ name: text("Fit", "القصّة"), choices: [{ id: fit.choices[0].id, label: text("Slim fit") }, { label: text("Regular") }] });
      expect(rules((await s.browser.patch(`${s.base}/specs/${fit.id}`, { name: {}, type: "text" }).expect(400)).body)).toEqual(["type:fixed"]);
      expect(rules((await s.browser.patch(`${s.base}/specs/${fit.id}`, { name: {}, choices: [{ id: material.id, label: text("x") }] }).expect(400)).body)).toEqual(["choices.0:unknown"]);
    });

    it("are valued per product, and a spec or a choice deleted since is simply no longer stated", async () => {
      const s = await store();
      const add = async (body: object) => (await s.browser.post(`${s.base}/specs`, body).expect(201)).body.data;
      const material = await add({ name: text("Material"), type: "text" });
      const weight = await add({ name: text("Weight"), type: "number" });
      const fit = await add({ name: text("Fit"), type: "choice", choices: [{ label: text("Slim") }, { label: text("Loose") }] });
      const save = (specs: object[], status = 200) => s.browser.put(`${s.at}/specs`, { specs }).expect(status);

      const saved = (await save([{ specId: fit.id, choiceId: fit.choices[0].id }, { specId: material.id, text: { en: " Test  cotton " } }, { specId: weight.id, number: 250.5 }])).body.data;
      expect(saved.specs).toEqual([
        { specId: material.id, text: text("Test cotton"), number: null, choiceId: null },
        { specId: weight.id, text: null, number: 250.5, choiceId: null },
        { specId: fit.id, text: null, number: null, choiceId: fit.choices[0].id },
      ]);
      expect(rules((await save([{ specId: fit.id, choiceId: material.id }], 400)).body)).toEqual(["specs.0:not_a_choice"]);
      expect(rules((await save([{ specId: s.product.id, number: 1 }], 400)).body)).toEqual(["specs.0:unknown"]);
      expect(rules((await save([{ specId: weight.id, number: 1 }, { specId: weight.id, number: 2 }], 400)).body)).toEqual(["specs.1:repeated"]);
      // A refusal changed nothing; the whole list replaces what was there.
      expect((await save([{ specId: weight.id, number: 300 }])).body.data.specs).toEqual([{ specId: weight.id, text: null, number: 300, choiceId: null }]);

      await save([{ specId: fit.id, choiceId: fit.choices[1].id }, { specId: weight.id, number: 300 }]);
      await s.browser.patch(`${s.base}/specs/${fit.id}`, { name: {}, choices: [{ id: fit.choices[0].id, label: {} }] }).expect(200);
      await s.browser.delete(`${s.base}/specs/${weight.id}`).expect(204);
      expect((await s.browser.get(s.at).expect(200)).body.data.specs).toEqual([]);
      await s.browser.delete(`${s.base}/specs/${weight.id}`).expect(404);
    });
  });

  it("asks the shopper up to five short questions, kept in order by their ids", async () => {
    const s = await store();
    const save = (fields: object[], status = 200) => s.browser.put(`${s.at}/buyer-fields`, { fields }).expect(status);
    const saved = (await save([{ label: text("Engraving text", "نص النقش"), required: true, maxLength: 30 }, { label: text("A note") }])).body.data.buyerFields;
    expect(saved).toEqual([
      { id: expect.any(String), label: text("Engraving text", "نص النقش"), required: true, maxLength: 30 },
      { id: expect.any(String), label: text("A note"), required: false, maxLength: 120 },
    ]);
    // A new order and a new label for one: each keeps its id and what was not sent.
    const again = (await save([{ id: saved[1].id, label: { ar: "ملاحظة" } }, { id: saved[0].id, label: {} }])).body.data.buyerFields;
    expect(again).toEqual([
      { id: saved[1].id, label: text("A note", "ملاحظة"), required: false, maxLength: 120 },
      { id: saved[0].id, label: text("Engraving text", "نص النقش"), required: true, maxLength: 30 },
    ]);
    expect(rules((await save([{ label: text("") }], 400)).body)).toEqual(["fields.0.label:required"]);
    expect(rules((await save([{ id: s.product.id, label: text("x") }], 400)).body)).toEqual(["fields.0:unknown"]);
    expect(rules((await save([{ label: text("x"), maxLength: 501 }], 400)).body)).toEqual(["fields.0.maxLength:max"]);
    expect((await save(Array.from({ length: 6 }, () => ({ label: text("x") })), 400)).body.errorCode).toBe("validation_failed");
    expect((await save([])).body.data.buyerFields).toEqual([]);
  });

  describe("formatted sections", () => {
    it("keeps each section as it was formatted, per language, in the merchant's order", async () => {
      const s = await store();
      const fileId = (await s.browser.upload(`/v1/workspaces/${s.workspaceId}/files`, { kind: "photo" }, { bytes: await png(), name: "one.png" }).expect(201)).body.data.id as string;
      const special = doc(
        { type: "heading", attrs: { level: 2 }, content: [words("What makes it special")] },
        p(words("Hand-made, "), words("every piece", [{ type: "bold" }]), words(" · "), words("returns", [{ type: "link", attrs: { href: "/returns" } }])),
        { type: "bulletList", content: [{ type: "listItem", content: [p(words("One"))] }] },
        { type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [p(words("Size"))] }, { type: "tableCell", content: [p(words("M"))] }] }] },
        { type: "image", attrs: { fileId, alt: "The front" } },
      );
      const save = (sections: object[], status = 200) => s.browser.put(`${s.at}/sections`, { sections }).expect(status);

      const saved = (await save([{ title: text("Specialties", "المميزات"), content: { en: special } }, { title: text("Care"), content: { en: doc(p(words("Wash cold."))), ar: doc(p(words("يغسل بماء بارد."))) } }])).body.data.sections;
      expect(saved).toHaveLength(2);
      expect(saved[0]).toEqual({ id: expect.any(String), title: text("Specialties", "المميزات"), content: { en: special, ar: null } });
      expect(saved[1].content.ar).toEqual(doc(p(words("يغسل بماء بارد."))));

      // Arabic written later for the first; the English it had stays. A new order by ids. Null clears a language.
      const again = (await save([{ id: saved[1].id, title: {}, content: { ar: null } }, { id: saved[0].id, title: {}, content: { ar: doc(p(words("مصنوع يدويًا."))) } }])).body.data.sections;
      expect(again.map((section: { id: string }) => section.id)).toEqual([saved[1].id, saved[0].id]);
      expect(again[0].content).toEqual({ en: doc(p(words("Wash cold."))), ar: null });
      expect(again[1].content).toEqual({ en: special, ar: doc(p(words("مصنوع يدويًا."))) });
      // A copy of the product carries its sections.
      const copy = (await s.browser.post(`${s.at}/duplicate`, {}).expect(201)).body.data;
      expect(copy.sections.map((section: { title: object }) => section.title)).toEqual([text("Care"), text("Specialties", "المميزات")]);
      expect(copy.sections[0].id).not.toBe(saved[1].id);
      expect((await save([])).body.data.sections).toEqual([]);
    });

    it("stores nothing the format does not name, and refuses what could run or lead away", async () => {
      const s = await store();
      const save = (content: object, status = 200) => s.browser.put(`${s.at}/sections`, { sections: [{ title: text("Test"), content: { en: content } }] }).expect(status);
      const kept = (await save(doc({ type: "paragraph", attrs: { style: "color:red", onclick: "run()" }, content: [{ ...words("Plain", [{ type: "bold", attrs: { style: "x" } }]), class: "big" }] }))).body.data.sections[0].content.en;
      expect(kept).toEqual(doc(p(words("Plain", [{ type: "bold" }]))));
      const stored = await t.prisma.productSection.findFirstOrThrow();
      expect(JSON.stringify(stored.content)).not.toMatch(/style|onclick|class/);

      const refusedFor = async (content: object) => rules((await save(content, 400)).body);
      expect(await refusedFor(doc({ type: "script", content: [words("run()")] }))).toEqual(["sections.0.content.en:unknown_node"]);
      expect(await refusedFor(doc(p(words("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))))).toEqual(["sections.0.content.en:bad_link"]);
      expect(await refusedFor(doc(p(words("x", [{ type: "textStyle", attrs: { color: "#f00" } }]))))).toEqual(["sections.0.content.en:unknown_mark"]);
      expect(await refusedFor({ html: "<b>x</b>" })).toEqual(["sections.0.content.en:not_a_document"]);
      expect(await refusedFor(doc({ type: "image", attrs: { src: "https://elsewhere.example/x.png" } }))).toEqual(["sections.0.content.en:bad_picture"]);
      // A picture is a ready picture of this workspace: another id, or another workspace's file, is not.
      expect(await refusedFor(doc({ type: "image", attrs: { fileId: s.product.id } }))).toEqual(["sections.0.content:not_a_picture"]);
      const other = await store("owner-2@example.test", "test-store-2");
      const theirs = (await other.browser.upload(`/v1/workspaces/${other.workspaceId}/files`, { kind: "photo" }, { bytes: await png(), name: "theirs.png" }).expect(201)).body.data.id as string;
      expect(await refusedFor(doc({ type: "image", attrs: { fileId: theirs } }))).toEqual(["sections.0.content:not_a_picture"]);
      expect((await s.browser.put(`${s.at}/sections`, { sections: Array.from({ length: 11 }, () => ({ title: text("x"), content: {} })) }).expect(400)).body.errorCode).toBe("validation_failed");
      // The refusals left the first section as it was.
      expect((await s.browser.get(s.at).expect(200)).body.data.sections[0].content.en).toEqual(doc(p(words("Plain", [{ type: "bold" }]))));
    });

    it("shows a stored document nobody can read as not written, never as an error", async () => {
      const s = await store();
      await t.prisma.productSection.create({ data: { productId: s.product.id, position: 0, title: text("Old"), content: { en: { nonsense: true }, ar: "<p>x</p>" } } });
      expect((await s.browser.get(s.at).expect(200)).body.data.sections).toEqual([{ id: expect.any(String), title: text("Old"), content: { en: null, ar: null } }]);
    });
  });

  it("is another store's to nobody, and an archived product's details are not changed", async () => {
    const s = await store();
    const other = await store("owner-2@example.test", "test-store-2");
    const spec = (await other.browser.post(`${other.base}/specs`, { name: text("Theirs"), type: "number" }).expect(201)).body.data;
    const theirs = `${s.base}/products/${other.product.id as string}`;
    await s.browser.put(`${theirs}/specs`, { specs: [] }).expect(404);
    await s.browser.put(`${theirs}/buyer-fields`, { fields: [] }).expect(404);
    await s.browser.put(`${theirs}/sections`, { sections: [] }).expect(404);
    await s.browser.patch(`${s.base}/specs/${spec.id}`, { name: text("Mine") }).expect(404);
    await s.browser.delete(`${s.base}/specs/${spec.id}`).expect(404);
    expect(rules((await s.browser.put(`${s.at}/specs`, { specs: [{ specId: spec.id, number: 1 }] }).expect(400)).body)).toEqual(["specs.0:unknown"]);
    expect((await s.browser.get(`${s.base}/specs`).expect(200)).body.data).toEqual([]);

    await s.browser.post(`${s.at}/archive`, {}).expect(200);
    for (const [part, body] of [["specs", { specs: [] }], ["buyer-fields", { fields: [] }], ["sections", { sections: [] }]] as const) expect((await s.browser.put(`${s.at}/${part}`, body).expect(409)).body.errorCode).toBe("product_archived");
  });

  it("gives staff the catalog's numbers across every store, and nobody else", async () => {
    const s = await store();
    const variantId = s.product.variants[0].id as string;
    await s.browser.patch(`${s.at}/variants/${variantId}`, { price: 1000, stock: 0 }).expect(200);
    await s.browser.post(`${s.at}/publish`, {}).expect(200);
    const second = (await s.browser.post(`${s.base}/products`, { title: { en: "Test product 2" } }).expect(201)).body.data;
    await s.browser.post(`${s.base}/products/${second.id as string}/archive`, {}).expect(200);
    await store("owner-2@example.test", "test-store-2");

    await t.createStaff({ username: "test-admin-1", role: "admin" });
    await t.createStaff({ username: "test-editor-1", role: "editor" });
    const admin = await newBrowser(t);
    await admin.signIn("test-admin-1");
    expect((await admin.get("/v1/admin/catalog/numbers").expect(200)).body.data).toEqual({ storesWithProducts: 2, products: 2, published: 1, archived: 1, variants: 2, outOfStock: 1, addedLast7Days: 3 });
    const editor = await newBrowser(t);
    await editor.signIn("test-editor-1");
    await editor.get("/v1/admin/catalog/numbers").expect(403);
    await s.browser.get("/v1/admin/catalog/numbers").expect(401);
  });
});
