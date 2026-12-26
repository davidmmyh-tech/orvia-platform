import { BUSINESS_BOUNDS } from "@orvistra/templates";
import { BRAND_CAPS } from "@/modules/core/brand/brand.module";
import { COMPILED_PRODUCTS, compileBrief, estimateBriefTokens } from "./brief-compiler";
import { BRIEF_CAPS, type BriefProductFacts, type BriefSections } from "./brief-rules";

const product = (extra: Partial<BriefProductFacts> = {}): BriefProductFacts => ({
  name: "Classic tote",
  description: "A large leather tote for every day",
  difference: "Stitched by hand, with your initials",
  priceRange: "1,200 to 1,800 EGP",
  link: "https://example.test/classic-tote",
  isKey: false,
  ...extra,
});

const full: BriefSections = {
  business: { offer: "Handmade leather bags, made to order", category: "handmade", sellsVia: ["social_pages", "online_store"], customersIn: "Cairo and Alexandria" },
  audience: { who: "Women 25 to 40 who buy gifts", why: "A gift that lasts and looks personal", language: "both", dialect: "egyptian" },
  voice: { tones: ["warm", "premium"], wordsToUse: ["handmade", "made to order"], wordsToAvoid: ["cheap"], emoji: "few", sample: "Made slowly, for someone you love." },
  goals: { mainGoal: "sales", seasons: ["ramadan", "eid"], ownDates: "Anniversary sale in March" },
  channels: { items: [{ channel: "instagram", handle: "@testbusiness1" }, { channel: "website", handle: "https://example.test" }] },
  rules: { neverSay: ["Never promise next-day delivery", "No prices in captions"], competitors: "Test Business 9", difference: "Every bag is made after the order" },
};
const empty: BriefSections = { business: null, audience: null, voice: null, goals: null, channels: null, rules: null };

describe("compileBrief", () => {
  it("says where to send people when the business set it, right after where its customers are", () => {
    const withLink = compileBrief({ ...full, business: { ...full.business!, sendTo: "https://testbusiness1.example/shop" } }, []);
    expect(withLink).toContain("Customers are in: Cairo and Alexandria\nSend people to (where they buy): https://testbusiness1.example/shop\n");
    expect(compileBrief(full, [])).not.toContain("Send people to");
    expect(compileBrief({ ...full, business: { ...full.business!, sendTo: null } }, [])).not.toContain("Send people to");
  });

  it("writes every section in a fixed order, with its labels", () => {
    expect(compileBrief(full, [product({ isKey: true })])).toBe(
      [
        "BRAND BRIEF",
        "Business: Handmade leather bags, made to order",
        "Category: handmade",
        "Sells through: social pages, its own online store",
        "Customers are in: Cairo and Alexandria",
        "Audience: Women 25 to 40 who buy gifts",
        "Why they buy: A gift that lasts and looks personal",
        "Content language: English and Arabic (Egyptian dialect)",
        "Voice: warm, premium",
        "Words to use: handmade, made to order",
        "Words to avoid: cheap",
        "Emoji: a few",
        'Sample of the voice: "Made slowly, for someone you love."',
        "Products and services:",
        "- Classic tote (key): A large leather tote for every day. Different because: Stitched by hand, with your initials. Price: 1,200 to 1,800 EGP",
        "Main goal now: sales",
        "Seasons that matter: Ramadan, Eid, Anniversary sale in March",
        "Channels: Instagram @testbusiness1, Website https://example.test",
        "Never say: Never promise next-day delivery; No prices in captions",
        "Competitors: Test Business 9",
        "What this business does differently: Every bag is made after the order",
      ].join("\n"),
    );
  });

  it("gives the same text for the same brief, so the provider's cache can hit: no dates, no ids", () => {
    const products = [product({ isKey: true }), product({ name: "Card holder" })];
    const first = compileBrief(full, products);
    expect(compileBrief(structuredClone(full), structuredClone(products))).toBe(first);
    expect(first).not.toMatch(/\d{4}-\d{2}-\d{2}|[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it("puts key products first with all they have; the others get their name and description only, and no product's link is sent", () => {
    const text = compileBrief(empty, [product({ name: "Card holder" }), product({ name: "Weekend bag", isKey: true })]);
    const lines = text.split("\n");
    expect(lines[2]).toMatch(/^- Weekend bag \(key\): .*Different because: .*Price: /);
    expect(lines[3]).toBe("- Card holder: A large leather tote for every day");
    expect(text).not.toContain("https://");
  });

  it(`lists ${COMPILED_PRODUCTS} products and counts the rest`, () => {
    const products = Array.from({ length: COMPILED_PRODUCTS + 3 }, (_, index) => product({ name: `Product ${index + 1}` }));
    const lines = compileBrief(empty, products).split("\n");
    expect(lines.filter((l) => l.startsWith("- Product"))).toHaveLength(COMPILED_PRODUCTS);
    expect(lines.at(-1)).toBe("- and 3 more, not listed");
  });

  it("labels in Arabic when the content is Arabic only", () => {
    const text = compileBrief({ ...full, audience: { ...full.audience!, language: "ar" } }, [product({ isKey: true })]);
    expect(text.split("\n")[0]).toBe("ملخص العلامة");
    expect(text).toContain("لغة المحتوى: العربية (اللهجة: المصرية)");
    expect(text).toContain("- Classic tote (أساسي): ");
    expect(text).not.toContain("Business:");
  });

  it("leaves out what is not filled in", () => {
    expect(compileBrief(empty, [])).toBe("BRAND BRIEF");
    const text = compileBrief({ ...empty, voice: { tones: ["calm", "direct"], wordsToUse: [], wordsToAvoid: [], emoji: "none", sample: null } }, []);
    expect(text).toBe("BRAND BRIEF\nVoice: calm, direct\nEmoji: none");
  });

  it("a usual brief is 300 to 600 tokens at most; a brief filled to every cap stays under 2,500, and under 3,250 with its brand and its contact at theirs", () => {
    expect(estimateBriefTokens(compileBrief(full, [product({ isKey: true }), product({ name: "Card holder" }), product({ name: "Weekend bag" })]))).toBeLessThanOrEqual(600);

    const fill = (length: number) => "x".repeat(length);
    const max: BriefSections = {
      business: { offer: fill(BRIEF_CAPS.offer), category: "health_fitness", sellsVia: ["online_store", "social_pages", "physical_shop", "marketplaces"], customersIn: fill(BRIEF_CAPS.customersIn) },
      audience: { who: fill(BRIEF_CAPS.who), why: fill(BRIEF_CAPS.why), language: "both", dialect: "msa" },
      voice: { tones: ["premium", "friendly", "playful"], wordsToUse: Array(BRIEF_CAPS.words).fill(fill(BRIEF_CAPS.word)), wordsToAvoid: Array(BRIEF_CAPS.words).fill(fill(BRIEF_CAPS.word)), emoji: "freely", sample: fill(BRIEF_CAPS.sample) },
      goals: { mainGoal: "returning_customers", seasons: ["ramadan", "eid", "valentines", "black_friday", "white_friday", "back_to_school"], ownDates: fill(BRIEF_CAPS.ownDates) },
      channels: { items: Array(BRIEF_CAPS.channels).fill({ channel: "whatsapp_business", handle: fill(BRIEF_CAPS.handle) }) },
      rules: { neverSay: Array(BRIEF_CAPS.neverSayItems).fill(fill(BRIEF_CAPS.neverSay)), competitors: fill(BRIEF_CAPS.competitors), difference: fill(BRIEF_CAPS.difference) },
    };
    const products = Array.from({ length: BRIEF_CAPS.products }, () =>
      product({ name: fill(BRIEF_CAPS.productName), description: fill(BRIEF_CAPS.productText), difference: fill(BRIEF_CAPS.productText), priceRange: fill(BRIEF_CAPS.priceRange), isKey: true }),
    );
    expect(estimateBriefTokens(compileBrief(max, products))).toBeLessThan(2_500);

    // With what other sections add to it: the name, the brand's colours and fonts, how the business is reached.
    const brand = { colors: Array.from({ length: BRAND_CAPS.compiledColors }, () => ({ hex: "#AABBCC", name: fill(BRAND_CAPS.colorName), role: "background" as const })), headingFont: fill(BRAND_CAPS.fontName), bodyFont: fill(BRAND_CAPS.fontName) };
    const place = { en: fill(BUSINESS_BOUNDS.area), ar: fill(BUSINESS_BOUNDS.area) };
    const day = [{ from: "10:00", to: "14:00" }, { from: "16:00", to: "22:00" }];
    const contact = { phone: "+201001234567", whatsapp: "+201001234567", email: fill(BUSINESS_BOUNDS.email), address: { governorate: { key: "CAI", name: { en: "Cairo", ar: "القاهرة" } }, area: { key: "other", name: place }, street: fill(BUSINESS_BOUNDS.street), landmark: fill(BUSINESS_BOUNDS.landmark), mapsLink: fill(BUSINESS_BOUNDS.mapsLink) }, hours: { days: { "0": [day[0]!], "1": [day[0]!], "2": day, "3": [], "4": [], "5": [], "6": day } } };
    const whole = compileBrief({ ...max, business: { ...max.business!, sendTo: fill(BRIEF_CAPS.sendTo) } }, products, brand, fill(BRIEF_CAPS.brandName), contact);
    // What a chat's reply counts on for the brief, as it estimates one (chats.ts, MAX_CONTEXT_TOKENS): 1.4 times this in English, three times in Arabic.
    expect(estimateBriefTokens(whole)).toBeLessThan(3_250);
  });

  it("starts with the brand's name when it is given, in the brief's language", () => {
    expect(compileBrief(full, [product()], undefined, "Luna Leather").split("\n").slice(0, 2)).toEqual(["BRAND BRIEF", "Brand name: Luna Leather"]);
    expect(compileBrief({ ...full, audience: { ...full.audience!, language: "ar" } }, [], undefined, "لونا").split("\n")[1]).toBe("اسم العلامة: لونا");
    expect(compileBrief(empty, [])).toBe("BRAND BRIEF");
  });

  describe("the brand", () => {
    const color = (hex: string, role: "main" | "accent" | "background" | "text" | "other" | null, name: string | null = null) => ({ hex, name, role });

    it("carries the colours that have a role, in role order, and the fonts by name", () => {
      const brand = { colors: [color("#C9A227", "accent", "Gold"), color("#EEEEEE", null, "Spare"), color("#1A2B3C", "main", "Deep navy"), color("#FFFFFF", "background")], headingFont: "Cairo", bodyFont: "Tajawal" };
      const lines = compileBrief(full, [product()], brand).split("\n");
      expect(lines.slice(-2)).toEqual(["Brand colours: main #1A2B3C (Deep navy), accent #C9A227 (Gold), background #FFFFFF", "Fonts: headings Cairo, body Tajawal"]);
      expect(lines.join("\n")).not.toContain("#EEEEEE");
    });

    it("adds nothing for a brand with no roles and no fonts, so the block is as it was", () => {
      const none = { colors: [color("#EEEEEE", null)], headingFont: null, bodyFont: null };
      expect(compileBrief(full, [product()], none)).toBe(compileBrief(full, [product()]));
      expect(compileBrief(empty, [], { ...none, bodyFont: "Rubik" })).toBe("BRAND BRIEF\nFonts: body Rubik");
    });

    it("lists at most 12 colours and counts the rest, so a long palette stays short", () => {
      const colors = Array.from({ length: 40 }, (_, i) => color(`#0000${String(i).padStart(2, "0")}`, "other"));
      const line = compileBrief(empty, [], { colors, headingFont: null, bodyFont: null }).split("\n")[1]!;
      expect(line.match(/#/g)).toHaveLength(12);
      expect(line.endsWith("and 28 more, not listed")).toBe(true);
    });

    it("is labelled in Arabic when the content is Arabic only", () => {
      const arabic = { ...empty, audience: { who: "مشترو الهدايا", why: "هدية تدوم", language: "ar" as const, dialect: "egyptian" as const } };
      const text = compileBrief(arabic, [], { colors: [color("#1A2B3C", "main")], headingFont: "Cairo", bodyFont: null });
      expect(text).toContain("ألوان العلامة: أساسي #1A2B3C");
      expect(text).toContain("الخطوط: العناوين Cairo");
    });
  });
});
