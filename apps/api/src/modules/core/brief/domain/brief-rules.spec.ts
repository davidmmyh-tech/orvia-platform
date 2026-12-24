import { DRAFT_PRODUCTS, DRAFT_SYSTEM, draftFrom, draftIsEmpty, fillFrom, firstJsonObject } from "./brief-draft-rules";
import { audienceProblems, brandNameOf, BRIEF_CAPS, type BriefSections, clean, cleanList, completion, isLink, isReady } from "./brief-rules";

const none: BriefSections = { business: null, audience: null, voice: null, goals: null, channels: null, rules: null };
const business = { offer: "Bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" } as const;
const audience = { who: "Gift buyers", why: "It lasts", language: "en", dialect: null } as const;
const voice = { tones: ["warm", "calm"], wordsToUse: [], wordsToAvoid: [], emoji: "none", sample: null } as const;

describe("brief rules", () => {
  it("is ready once the business, a product, the audience and the voice are done; the rest is optional", () => {
    const required: BriefSections = { ...none, business: { ...business, sellsVia: [...business.sellsVia] }, audience: { ...audience }, voice: { ...voice, tones: [...voice.tones], wordsToUse: [], wordsToAvoid: [] } };
    expect(isReady(completion(required, 1))).toBe(true);
    expect(isReady(completion(required, 0))).toBe(false);
    expect(isReady(completion({ ...required, voice: null }, 1))).toBe(false);
    expect(completion(required, 1)).toEqual({ business: true, products: true, audience: true, voice: true, goals: false, channels: false, rules: false });
    // Channels with nothing in them are not done.
    expect(completion({ ...none, channels: { items: [] } }, 0).channels).toBe(false);
  });

  it("Arabic content names its dialect; English-only content has none", () => {
    expect(audienceProblems({ language: "ar", dialect: null })).toEqual([{ field: "dialect", rule: "needed_for_arabic" }]);
    expect(audienceProblems({ language: "both", dialect: null })).toEqual([{ field: "dialect", rule: "needed_for_arabic" }]);
    expect(audienceProblems({ language: "en", dialect: "gulf" })).toEqual([{ field: "dialect", rule: "only_for_arabic" }]);
    expect(audienceProblems({ language: "both", dialect: "msa" })).toEqual([]);
    expect(audienceProblems({ language: "en", dialect: null })).toEqual([]);
  });

  it("cleans texts and lists: trimmed, single spaces, empty ones dropped, each once", () => {
    expect(clean("  made   to\n order ")).toBe("made to order");
    expect(clean("   ")).toBeNull();
    expect(cleanList([" handmade ", "", "Handmade", "made  to order"])).toEqual(["handmade", "made to order"]);
  });

  it("takes http and https links only", () => {
    expect(isLink("https://example.test/a")).toBe(true);
    expect(isLink("http://example.test")).toBe(true);
    expect(isLink("example.test")).toBe(false);
    expect(isLink("javascript:alert(1)")).toBe(false);
  });
});

describe("the brief shortcut's draft", () => {
  it("asks for JSON only, from the description only, and names every list", () => {
    expect(DRAFT_SYSTEM).toContain("one JSON object and nothing else");
    expect(DRAFT_SYSTEM).toContain("never invent a price");
    expect(DRAFT_SYSTEM).toContain("Choices are yours to make");
    expect(DRAFT_SYSTEM).toContain('"egyptian" | "gulf" | "levantine" | "msa"');
  });

  it("finds the JSON object inside the words or code block around it", () => {
    expect(firstJsonObject('Here it is:\n```json\n{"a": {"b": "}"}}\n```')).toEqual({ a: { b: "}" } });
    expect(firstJsonObject("Test reply: {not json} then {\"ok\": true}")).toEqual({ ok: true });
    expect(firstJsonObject("no object here")).toBeNull();
    expect(firstJsonObject("[1, 2]")).toBeNull();
  });

  it("keeps only what fits the brief's lists and caps", () => {
    const draft = draftFrom(
      JSON.stringify({
        business: { offer: `  Leather   bags ${"x".repeat(300)}`, category: "weapons", sellsVia: ["social_pages", "the moon", "social_pages"], customersIn: 7 },
        products: [{ name: "Tote", description: "A bag", priceRange: "" }, { description: "No name" }, "not a product", ...Array(9).fill({ name: "More" })],
        audience: { who: "Gift buyers", language: "en", dialect: "egyptian" },
        voice: { tones: ["warm", "loud", "calm", "bold", "direct"], wordsToUse: ["handmade", "Handmade", 4], emoji: "lots" },
        goals: { mainGoal: "sales", seasons: ["eid", "christmas"] },
        rules: { neverSay: [], competitors: "  " },
        extra: { anything: true },
      }),
    )!;
    expect(draft.business).toEqual({ offer: `Leather bags ${"x".repeat(300)}`.slice(0, BRIEF_CAPS.offer).trim(), sellsVia: ["social_pages"] });
    expect(draft.products).toHaveLength(DRAFT_PRODUCTS);
    expect(draft.products[0]).toEqual({ name: "Tote", description: "A bag" });
    // English content has no dialect.
    expect(draft.audience).toEqual({ who: "Gift buyers", language: "en" });
    expect(draft.voice).toEqual({ tones: ["warm", "calm", "bold"], wordsToUse: ["handmade"] });
    expect(draft.goals).toEqual({ mainGoal: "sales", seasons: ["eid"] });
    expect(draft.rules).toBeNull();
    expect(draft).not.toHaveProperty("extra");
  });

  it("keeps the dialect with Arabic content", () => {
    expect(draftFrom('{"audience": {"language": "both", "dialect": "egyptian"}}')!.audience).toEqual({ language: "both", dialect: "egyptian" });
  });

  it("is null without a JSON object, and empty when the object has nothing usable", () => {
    expect(draftFrom("Sorry, I cannot help with that.")).toBeNull();
    expect(draftIsEmpty(draftFrom('{"business": {"category": "weapons"}, "products": "none"}')!)).toBe(true);
    expect(draftIsEmpty(draftFrom('{"products": [{"name": "Tote"}]}')!)).toBe(false);
  });
});

describe("what of a draft is saved as it is", () => {
  const draft = (json: object) => draftFrom(JSON.stringify(json))!;

  it("takes a section that has everything its form asks for, with the empty defaults of the rest", () => {
    const fill = fillFrom(
      draft({
        business: { offer: "Leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" },
        audience: { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" },
        voice: { tones: ["warm", "calm"], emoji: "few" },
        goals: { mainGoal: "sales" },
        rules: { difference: "Made to order" },
        products: [{ name: "Tote", description: "A bag", difference: "Stitched by hand" }],
      }),
    );
    expect(fill).toEqual({
      business: { name: null, offer: "Leather bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo", sendTo: null },
      audience: { who: "Gift buyers", why: "A gift that lasts", language: "both", dialect: "egyptian" },
      voice: { tones: ["warm", "calm"], wordsToUse: [], wordsToAvoid: [], emoji: "few", sample: null },
      goals: { mainGoal: "sales", seasons: [], ownDates: null },
      rules: { neverSay: [], competitors: null, difference: "Made to order" },
      products: [{ name: "Tote", description: "A bag", difference: "Stitched by hand", priceRange: null, link: null, isKey: false }],
    });
  });

  it("leaves out a part that misses something: it stays a draft the person completes", () => {
    const fill = fillFrom(
      draft({
        business: { offer: "Leather bags", category: "handmade", customersIn: "Cairo" },
        audience: { who: "Gift buyers", why: "A gift that lasts", language: "ar" },
        voice: { tones: ["warm"], emoji: "few" },
        goals: { seasons: ["ramadan"] },
        products: [{ name: "Tote", description: "A bag" }],
      }),
    );
    expect(fill).toEqual({ business: null, audience: null, voice: null, goals: null, rules: null, products: [] });
    // English content needs no dialect.
    expect(fillFrom(draft({ audience: { who: "Gift buyers", why: "A gift that lasts", language: "en" } })).audience).toEqual({ who: "Gift buyers", why: "A gift that lasts", language: "en", dialect: null });
  });
});

describe("brandNameOf", () => {
  it("is the name given in the brief, else the workspace's", () => {
    const business = { offer: "Bags", category: "handmade" as const, sellsVia: ["social_pages" as const], customersIn: "Cairo" };
    expect(brandNameOf(null, "Test Business 1")).toBe("Test Business 1");
    expect(brandNameOf(business, "Test Business 1")).toBe("Test Business 1");
    expect(brandNameOf({ ...business, name: null }, "Test Business 1")).toBe("Test Business 1");
    expect(brandNameOf({ ...business, name: "Test Brand 1" }, "Test Business 1")).toBe("Test Brand 1");
  });
});
