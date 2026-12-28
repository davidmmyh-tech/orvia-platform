import { changesSomething, type DraftContext, draftMissing, draftRequest, draftsNote, EMPTY_PROPOSAL, numbersIn, numbersPlan, readDraft, replacesNumbers, statedPrice, statedStock, withGroup, wordsTogether } from "./product-draft-rules";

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
    // A currency with no smaller unit cannot hold a fraction.
    expect(statedPrice(99.5, stated, 0)).toBeNull();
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

    const nothing = { price: false, stock: false, pictures: false, description: text("") };
    expect(draftMissing(EMPTY_PROPOSAL, nothing, ["en", "ar"])).toEqual(["price", "stock", "picture", "description"]);
    expect(draftMissing(before, nothing, ["en"])).toEqual([]);
    expect(draftMissing({ ...before, pictures: [] }, nothing, ["en", "ar"])).toEqual(["picture", "description"]);
    // What the product already has is not missing.
    expect(draftMissing({ ...EMPTY_PROPOSAL, description: text("x", "y") }, { ...nothing, price: true, stock: true, pictures: true }, ["en", "ar"])).toEqual([]);
    expect(draftMissing(EMPTY_PROPOSAL, { price: true, stock: true, pictures: true, description: text("Its own words.", "كلامه") }, ["en", "ar"])).toEqual([]);
    expect(draftMissing(EMPTY_PROPOSAL, { price: true, stock: true, pictures: true, description: text("Its own words.") }, ["en", "ar"])).toEqual(["description"]);
  });

  it("finds a change of a product that exists in any one part of the answer, its own pictures aside", () => {
    const own = [{ fileId: "f1", alt: text("") }];
    expect(changesSomething(EMPTY_PROPOSAL, true)).toBe(false);
    // A run with no pictures given shows the product's own ones back: nothing new in that.
    expect(changesSomething({ ...EMPTY_PROPOSAL, pictures: own }, false)).toBe(false);
    expect(changesSomething({ ...EMPTY_PROPOSAL, pictures: own }, true)).toBe(true);
    for (const part of [{ title: text("", "شنطة") }, { description: text("A bag.") }, { category: { id: CATEGORY } }, { specs: [{ specId: MATERIAL, text: text("Leather") }] }, { options: [{ name: text("Size"), values: [text("S"), text("L")] }] }, { price: 30_000 }, { stock: 0 }]) {
      expect(changesSomething({ ...EMPTY_PROPOSAL, ...part }, false)).toBe(true);
    }
  });

  describe("the price and the stock number of a product that exists", () => {
    const variant = (id: string, price: number | null, stock: number | null, salePrice: number | null = null) => ({ id, price, stock, salePrice });

    it("takes the place of the one number the product has, and says what it was", () => {
      const plan = numbersPlan({ price: 30_000, stock: 35 }, [variant("a", 25_000, 20)]);
      expect(plan).toEqual({ price: { from: 25_000, effect: "set" }, stock: { from: 20, effect: "set" }, saleEnds: false, variants: [{ id: "a", price: 30_000, stock: 35 }] });
      expect(replacesNumbers(plan)).toBe(true);
      // None left to sell is a number too.
      expect(numbersPlan({ price: null, stock: 0 }, [variant("a", 25_000, 20)])).toMatchObject({ price: { from: 25_000, effect: null }, stock: { from: 20, effect: "set" }, variants: [{ id: "a", stock: 0 }] });
    });

    it("changes nothing where the draft holds no number, or the one there is", () => {
      const same = numbersPlan({ price: 25_000, stock: 20 }, [variant("a", 25_000, 20)]);
      expect(same).toEqual({ price: { from: 25_000, effect: null }, stock: { from: 20, effect: null }, saleEnds: false, variants: [] });
      expect(replacesNumbers(same)).toBe(false);
      expect(numbersPlan({ price: null, stock: null }, [variant("a", 25_000, 20), variant("b", 40_000, 5)])).toEqual({ price: { from: null, effect: null }, stock: { from: null, effect: null }, saleEnds: false, variants: [] });
    });

    it("gives a product with no numbers its first ones, on every variant, with nothing replaced", () => {
      const plan = numbersPlan({ price: 25_000, stock: 20 }, [variant("a", null, null), variant("b", null, null)]);
      expect(plan).toMatchObject({ price: { from: null, effect: "set" }, stock: { from: null, effect: "set" }, variants: [{ id: "a", price: 25_000, stock: 20 }, { id: "b", price: 25_000, stock: 20 }] });
      expect(replacesNumbers(plan)).toBe(false);
    });

    it("changes a price all the variants share on all of them, and leaves prices and counts of their own alone", () => {
      const shared = numbersPlan({ price: 30_000, stock: 50 }, [variant("a", 25_000, 20), variant("b", 25_000, 5), variant("c", null, null)]);
      expect(shared).toMatchObject({ price: { from: 25_000, effect: "set" }, stock: { from: null, effect: "fills" }, variants: [{ id: "a", price: 30_000 }, { id: "b", price: 30_000 }, { id: "c", price: 30_000, stock: 50 }] });
      expect(shared.variants[0]).not.toHaveProperty("stock");
      const own = numbersPlan({ price: 30_000, stock: 50 }, [variant("a", 25_000, 20), variant("b", 40_000, 5)]);
      expect(own).toEqual({ price: { from: null, effect: "kept" }, stock: { from: null, effect: "kept" }, saleEnds: false, variants: [] });
      expect(replacesNumbers(own)).toBe(false);
      expect(numbersPlan({ price: 30_000, stock: null }, [variant("a", 25_000, 20), variant("b", 40_000, 5), variant("c", null, 1)])).toMatchObject({ price: { from: null, effect: "fills" }, variants: [{ id: "c", price: 30_000 }] });
    });

    it("takes off a sale price that is not under the new price, and only that one", () => {
      expect(numbersPlan({ price: 18_000, stock: null }, [variant("a", 25_000, 20, 20_000), variant("b", 25_000, 20, 15_000), variant("c", 25_000, 20)])).toMatchObject({
        saleEnds: true,
        variants: [{ id: "a", price: 18_000, salePrice: null }, { id: "b", price: 18_000 }, { id: "c", price: 18_000 }],
      });
      expect(numbersPlan({ price: 20_000, stock: null }, [variant("a", 25_000, 20, 20_000)])).toMatchObject({ saleEnds: true, variants: [{ id: "a", price: 20_000, salePrice: null }] });
      expect(numbersPlan({ price: 30_000, stock: null }, [variant("a", 25_000, 20, 20_000)])).toMatchObject({ saleEnds: false, variants: [{ id: "a", price: 30_000 }] });
    });
  });

  it("tells the Team chat each undecided draft by its id, its name in one short line, and how to ask for it differently", () => {
    expect(draftsNote([])).toBe("");
    const note = draftsNote([
      { id: "d1", name: "Leather\n tote", productId: null, state: "waiting" },
      { id: "d2", name: "x".repeat(200), productId: "p1", state: "making" },
      { id: "d3", name: "Belt", productId: null, state: "failed" },
    ]);
    expect(note).toContain('- draft d1: "Leather tote", a new product, waits for the person to approve it');
    expect(note).toContain(`- draft d2: "${"x".repeat(80)}", for the product p1, being prepared now`);
    expect(note).toContain('- draft d3: "Belt", a new product, could not be prepared');
    expect(note).toContain('"changes": its id');
  });

  it("puts what was said later first and loses nothing said before, or says the two do not fit", () => {
    const words = wordsTogether("Make the stock 20", "Change the price to 350 EGP")!;
    expect(words.startsWith("Make the stock 20\n")).toBe(true);
    expect(words.endsWith("\nChange the price to 350 EGP")).toBe(true);
    expect(wordsTogether("The same ", " The same")).toBe("The same");
    expect(wordsTogether("Now", "")).toBe("Now");
    expect(wordsTogether("Now", "x".repeat(1_990))).toBeNull();
  });

  it("asks with the person's words first, the store's categories and specs by id, and the part asked again", () => {
    const { content } = draftRequest({ context: context(), currency: "EGP", now: null, group: null, note: null, picturesShown: 3 });
    expect(content.startsWith("[What the person said about the product]\nLeather tote, two sizes, 250 EGP, 20 in stock")).toBe(true);
    expect(content).toContain(`"${CATEGORY}": Bags`);
    expect(content).toContain(`"${FIT}": Fit (choice: "${SLIM}" = Slim)`);
    expect(content).toContain("Currency: EGP.");
    expect(content).toContain("3 given, numbered from 1 in the order given.");
    const again = draftRequest({ context: context({ fileIds: Array.from({ length: 6 }, (_, at) => `f${String(at)}`), hasOptions: true }), currency: "EGP", now: EMPTY_PROPOSAL, group: "texts", note: "Shorter", picturesShown: 4 }).content;
    expect(again).toContain("you see the first 4");
    expect(again).toContain("Currency: EGP.");
    expect(again).toContain("propose none");
    // One part again is a part of the whole product: nothing about leaving parts out.
    expect(again).not.toContain("[A product the store already has]");
    // What is asked again opens the request.
    expect(again.startsWith(`[Asked again]\nOnly this part is used from your answer: "title", "description" and "slug".\nWhat the person wants changed: Shorter`)).toBe(true);
  });

  it("asks only for what is to change on a product the store has, and starts a draft made again from the one it replaces", () => {
    const now = { ...EMPTY_PROPOSAL, title: text("Canvas tote") };
    const ask = (over: Partial<Parameters<typeof draftRequest>[0]> = {}) => draftRequest({ context: context({ words: "Make it 300" }), currency: "EGP", now, exists: true, group: null, note: null, picturesShown: 3, ...over }).content;
    expect(ask()).toContain("[A product the store already has]\nGive only the parts the person's words ask to change");
    expect(ask()).not.toContain("[The draft this takes the place of]");
    // Asked for with nothing said: the whole product is prepared.
    expect(ask({ context: context({ words: "" }) })).not.toContain("[A product the store already has]");
    expect(ask({ exists: false })).not.toContain("[A product the store already has]");
    const replaced = { ...EMPTY_PROPOSAL, title: text("Leather tote"), description: text("A long story."), options: [{ name: text("Size"), values: [text("Small"), text("Large")] }], price: 25_000 };
    const again = ask({ now: null, exists: false, replaced });
    expect(again).toContain(`[The draft this takes the place of]\nKeep of it what the person's words do not change.\n${JSON.stringify({ title: replaced.title, description: replaced.description, options: replaced.options })}`);
    expect(again).not.toContain("[What it says now]");
  });
});
