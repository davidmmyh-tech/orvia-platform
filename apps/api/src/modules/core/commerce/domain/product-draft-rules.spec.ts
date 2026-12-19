import { type DraftContext, draftMissing, draftRequest, EMPTY_PROPOSAL, numbersIn, readDraft, statedPrice, statedStock, withGroup } from "./product-draft-rules";

const text = (en: string, ar = "") => ({ en, ar });
const CATEGORY = "11111111-1111-4111-8111-111111111111";
const MATERIAL = "22222222-2222-4222-8222-222222222222";
const FIT = "33333333-3333-4333-8333-333333333333";
const SLIM = "44444444-4444-4444-8444-444444444444";
const context = (over: Partial<DraftContext> = {}): DraftContext => ({
  languages: ["en", "ar"],
  minorUnits: 2,
  words: "Leather tote, two sizes, 250 EGP, 20 in stock",
  categories: [{ id: CATEGORY, name: text("Bags", "حقائب") }],
  specs: [
    { id: MATERIAL, name: text("Material"), type: "text", choices: [] },
    { id: FIT, name: text("Fit"), type: "choice", choices: [{ id: SLIM, label: text("Slim") }] },
  ],
  fileIds: ["f1", "f2", "f3"],
  hasOptions: false,
  ...over,
});

describe("the Store manager's rules", () => {
  it("reads the numbers a person wrote, in any digits", () => {
    expect([...numbersIn("250 EGP, 20 in stock")]).toEqual([250, 20]);
    expect([...numbersIn("السعر ٢٥٠ جنيه والمخزون ٢٠")]).toEqual([250, 20]);
    expect([...numbersIn("۱۲۳ and 1,250.50 and 99٫5 and ١٬٥٠٠")]).toEqual([123, 1250.5, 99.5, 1500]);
    // A comma that is not before three digits separates two numbers.
    expect([...numbersIn("sizes 38,40")]).toEqual([38, 40]);
  });

  it("keeps a price or a stock number only when the person wrote that very number", () => {
    const stated = numbersIn("250 جنيه, ٢٠ in stock, 99.5");
    expect(statedPrice(250, stated, 2)).toBe(25_000);
    expect(statedPrice("250", stated, 2)).toBe(25_000);
    expect(statedPrice("٢٥٠ EGP", stated, 2)).toBe(25_000);
    expect(statedPrice(99.5, stated, 2)).toBe(9_950);
    // Worked out, rounded or guessed: not what was written.
    expect(statedPrice(249, stated, 2)).toBeNull();
    expect(statedPrice(100, stated, 2)).toBeNull();
    expect(statedPrice(0, numbersIn("0"), 2)).toBeNull();
    // A currency with no smaller unit cannot hold a fraction, and a store with no currency takes no price.
    expect(statedPrice(99.5, stated, 0)).toBeNull();
    expect(statedPrice(250, stated, null)).toBeNull();
    expect(statedStock(20, stated)).toBe(20);
    expect(statedStock("20", stated)).toBe(20);
    expect(statedStock(21, stated)).toBeNull();
    expect(statedStock(99.5, stated)).toBeNull();
    expect(statedStock(null, stated)).toBeNull();
  });

  it("reads an answer into a draft within the catalog's bounds, and trusts none of it", () => {
    const draft = readDraft(
      {
        title: { en: "  Leather   tote ", ar: "حقيبة جلد", fr: "Sac" },
        description: { en: "A bag.\n\n\n\nFor every day.", ar: "x".repeat(2001) },
        slug: "leather-tote",
        category: { existing: CATEGORY },
        specs: [
          { spec: MATERIAL, text: { en: "Leather" } },
          { spec: MATERIAL, text: { en: "Again" } },
          { spec: FIT, choice: "not-a-choice" },
          { spec: FIT, choice: SLIM },
          { new: { en: "Strap length" }, type: "number", number: 60 },
          { new: { en: "material" }, type: "text", text: { en: "Known by name already" } },
          { new: { en: "Lining" }, type: "text" },
        ],
        options: [
          { name: { en: "Size" }, values: [{ en: "Small" }, { en: "Large" }, { en: "small" }] },
          { name: { en: "One value" }, values: [{ en: "Only" }] },
        ],
        price: "250",
        stock: 20,
        pictures: [{ picture: 2, alt: { en: "The bag on a table" } }, { picture: 9, alt: { en: "Not given" } }, { picture: 2, alt: { en: "Twice" } }],
        published: true,
        shipping: "free",
      },
      context(),
    );
    expect(draft).toEqual({
      title: text("Leather tote", "حقيبة جلد"),
      // A text too long for its place is left out, never cut.
      description: text("A bag.\n\nFor every day."),
      slug: "leather-tote",
      category: { id: CATEGORY },
      specs: [
        { specId: MATERIAL, text: text("Leather") },
        { specId: FIT, choiceId: SLIM },
        { key: "new-1", name: text("Strap length"), type: "number", number: 60 },
      ],
      options: [{ name: text("Size"), values: [text("Small"), text("Large")] }],
      price: 25_000,
      stock: 20,
      // Asked for first, then the ones it did not place, in the order given.
      pictures: [
        { fileId: "f2", alt: text("The bag on a table") },
        { fileId: "f1", alt: text("") },
        { fileId: "f3", alt: text("") },
      ],
    });
    expect(readDraft("not an object", context())).toEqual(EMPTY_PROPOSAL);
    expect(readDraft(null, context())).toEqual(EMPTY_PROPOSAL);
  });

  it("takes no number the person did not write, no option for a product that has its own, and one language for a store with one", () => {
    const answer = { title: { en: "Tote", ar: "حقيبة" }, price: 300, stock: 5, options: [{ name: { en: "Size" }, values: [{ en: "S" }, { en: "L" }] }], category: { new: { en: "bags" } }, slug: "Not A Slug" };
    const draft = readDraft(answer, context({ hasOptions: true, languages: ["en"] }));
    expect(draft).toMatchObject({ title: text("Tote"), price: null, stock: null, options: [], slug: null });
    // A "new" category the store has by name is that category.
    expect(draft.category).toEqual({ id: CATEGORY });
    expect(readDraft({ category: { new: { en: "Wallets" } } }, context()).category).toEqual({ name: text("Wallets") });
    // More combinations than a product takes: the option that would pass the bound is left out.
    const many = (count: number) => Array.from({ length: count }, (_, at) => ({ en: `v${String(at)}` }));
    expect(readDraft({ options: [{ name: { en: "A" }, values: many(50) }, { name: { en: "B" }, values: many(3) }, { name: { en: "C" }, values: many(2) }] }, context()).options.map((option) => option.name.en)).toEqual(["A", "C"]);
  });

  it("changes one group of a draft and leaves the rest, and says what is still missing", () => {
    const before = readDraft({ title: { en: "Tote" }, description: { en: "A bag." }, price: 250, stock: 20, category: { existing: CATEGORY } }, context());
    const fresh = readDraft({ title: { en: "Leather tote" }, description: { en: "Warmer words.", ar: "كلمات" }, price: 20 }, context());
    expect(withGroup(before, fresh, "texts")).toMatchObject({ title: text("Leather tote"), description: text("Warmer words.", "كلمات"), price: 25_000, category: { id: CATEGORY } });
    expect(withGroup(before, fresh, "variants")).toMatchObject({ title: text("Tote"), price: 2_000, stock: null });
    expect(withGroup(before, fresh, "details")).toMatchObject({ title: text("Tote"), category: null });

    const nothing = { price: false, stock: false, pictures: false };
    expect(draftMissing(EMPTY_PROPOSAL, nothing, ["en", "ar"])).toEqual(["price", "stock", "picture", "description"]);
    expect(draftMissing(before, nothing, ["en"])).toEqual([]);
    expect(draftMissing({ ...before, pictures: [] }, nothing, ["en", "ar"])).toEqual(["picture", "description"]);
    // What the product already has is not missing.
    expect(draftMissing({ ...EMPTY_PROPOSAL, description: text("x", "y") }, { price: true, stock: true, pictures: true }, ["en", "ar"])).toEqual([]);
  });

  it("asks with the person's words first, the store's categories and specs by id, and the part asked again", () => {
    const { content } = draftRequest({ context: context(), currency: "EGP", now: null, group: null, note: null, picturesShown: 3 });
    expect(content.startsWith("[What the person said about the product]\nLeather tote, two sizes, 250 EGP, 20 in stock")).toBe(true);
    expect(content).toContain(`"${CATEGORY}": Bags`);
    expect(content).toContain(`"${FIT}": Fit (choice: "${SLIM}" = Slim)`);
    expect(content).toContain("Currency: EGP.");
    expect(content).toContain("3 given, numbered from 1 in the order given.");
    const again = draftRequest({ context: context({ fileIds: Array.from({ length: 6 }, (_, at) => `f${String(at)}`), hasOptions: true }), currency: null, now: EMPTY_PROPOSAL, group: "texts", note: "Shorter", picturesShown: 4 }).content;
    expect(again).toContain("you see the first 4");
    expect(again).toContain("not chosen yet, so leave the price out");
    expect(again).toContain("propose none");
    // What is asked again opens the request.
    expect(again.startsWith(`[Asked again]\nOnly this part is used from your answer: "title", "description" and "slug".\nWhat the person wants changed: Shorter`)).toBe(true);
  });
});
