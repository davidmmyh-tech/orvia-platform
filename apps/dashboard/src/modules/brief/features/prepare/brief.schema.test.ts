import { describe, expect, it } from "vitest";
import type { Brief } from "../../shared/brief.service";
import {
  addWord,
  audienceSchema,
  audienceValues,
  businessSchema,
  businessValues,
  channelsSchema,
  freeChannels,
  productSchema,
  productValues,
  requiredDone,
  shortcutSchema,
  toBody,
  toProductBody,
  voiceSchema,
  voiceValues,
} from "./brief.schema";

const business = { name: "", offer: " Leather bags ", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo", sendTo: "" };
const audience = { who: "Gift buyers", why: "A gift that lasts", language: "ar", dialect: "egyptian" };
const voice = { tones: ["warm", "premium"], wordsToUse: [], wordsToAvoid: [], emoji: "few", sample: "" };
const product = { name: "Tote", description: "A tote", difference: "By hand", priceRange: "", link: "", isKey: false };
const fields = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  result.error?.issues.map((issue) => [issue.path.join("."), issue.message]);

describe("brief rules", () => {
  it("the business needs its line, a category from the list, somewhere it sells and where its customers are", () => {
    expect(businessSchema.parse(business).offer).toBe("Leather bags");
    expect(fields(businessSchema.safeParse({ name: "", offer: " ", category: "", sellsVia: [], customersIn: "", sendTo: "" }))).toEqual([
      ["offer", "validation.required"],
      ["category", "validation.required"],
      ["sellsVia", "validation.pickOne"],
      ["customersIn", "validation.required"],
    ]);
    expect(businessSchema.safeParse({ ...business, category: "weapons" }).success).toBe(false);
    expect(fields(businessSchema.safeParse({ ...business, offer: "x".repeat(201) }))).toEqual([
      ["offer", "validation.tooLong"],
    ]);
  });

  it("Arabic content names its dialect; English content sends none", () => {
    expect(fields(audienceSchema.safeParse({ ...audience, dialect: "" }))).toEqual([
      ["dialect", "validation.required"],
    ]);
    expect(fields(audienceSchema.safeParse({ ...audience, language: "both", dialect: "" }))).toEqual([
      ["dialect", "validation.required"],
    ]);
    expect(toBody.audience(audienceSchema.parse(audience)).dialect).toBe("egyptian");
    // A dialect chosen before the language changed is dropped.
    expect(toBody.audience(audienceSchema.parse({ ...audience, language: "en" })).dialect).toBeNull();
  });

  it("the voice takes 2 or 3 tones and an emoji choice", () => {
    expect(voiceSchema.safeParse(voice).success).toBe(true);
    expect(fields(voiceSchema.safeParse({ ...voice, tones: ["warm"] }))).toEqual([
      ["tones", "brief.voice.tones.error"],
    ]);
    expect(fields(voiceSchema.safeParse({ ...voice, tones: ["warm", "calm", "bold", "direct"] }))).toEqual([
      ["tones", "brief.voice.tones.error"],
    ]);
    expect(fields(voiceSchema.safeParse({ ...voice, emoji: "" }))).toEqual([["emoji", "validation.required"]]);
    expect(toBody.voice(voiceSchema.parse({ ...voice, sample: "  " })).sample).toBeNull();
  });

  it("a product needs its name and two short texts; its link is a full web address or empty", () => {
    expect(toProductBody(productSchema.parse(product))).toEqual({
      name: "Tote",
      description: "A tote",
      difference: "By hand",
      priceRange: null,
      link: null,
      isKey: false,
    });
    expect(fields(productSchema.safeParse({ ...product, link: "example.test/tote" }))).toEqual([
      ["link", "brief.product.link.error"],
    ]);
    expect(productSchema.safeParse({ ...product, link: "javascript:alert(1)" }).success).toBe(false);
    expect(productSchema.safeParse({ ...product, link: "https://example.test/tote" }).success).toBe(true);
    expect(fields(productSchema.safeParse({ ...product, name: "", description: "x".repeat(161) }))).toEqual([
      ["name", "validation.required"],
      ["description", "validation.tooLong"],
    ]);
  });

  it("channels hold at most 10, each with its link or handle", () => {
    const item = { channel: "other", handle: "Snapchat" };
    expect(channelsSchema.safeParse({ items: Array(10).fill(item) }).success).toBe(true);
    expect(channelsSchema.safeParse({ items: Array(11).fill(item) }).success).toBe(false);
    expect(channelsSchema.safeParse({ items: [{ channel: "instagram", handle: " " }] }).success).toBe(false);
  });

  it("the shortcut takes 20 to 1,500 characters", () => {
    expect(fields(shortcutSchema.safeParse({ text: "   We sell bags.   " }))).toEqual([
      ["text", "brief.shortcut.tooShort"],
    ]);
    expect(shortcutSchema.safeParse({ text: "We sell leather bags in Cairo." }).success).toBe(true);
    expect(shortcutSchema.safeParse({ text: "x".repeat(1501) }).success).toBe(false);
  });
});

describe("brief form values", () => {
  it("start from what is saved, with a draft's fields over it; a choice not made is empty", () => {
    // The brand's name starts as the one the API says is in use; a name the draft read goes over it.
    expect(businessValues(null, "Test Business 1")).toEqual({ name: "Test Business 1", offer: "", category: "", sellsVia: [], customersIn: "", sendTo: "" });
    expect(businessValues(null, "Test Business 1", { name: "Test Brand 1" }).name).toBe("Test Brand 1");
    expect(toBody.business({ ...businessSchema.parse(business), name: " " }).name).toBeNull();
    expect(fields(businessSchema.safeParse({ ...business, name: "x".repeat(81) }))).toEqual([["name", "validation.tooLong"]]);
    const saved: Brief["business"] = { name: null, offer: "Bags", category: "handmade", sellsVia: ["social_pages"], customersIn: "Cairo" };
    expect(businessValues(saved, "Test Business 1", { offer: "Leather bags", category: "fashion" })).toEqual({
      name: "Test Business 1",
      offer: "Leather bags",
      category: "fashion",
      sellsVia: ["social_pages"],
      customersIn: "Cairo",
      sendTo: "",
    });
    // Where to send people is optional: blank is sent as nothing, and it has a cap.
    expect(toBody.business(businessSchema.parse({ ...business, sendTo: "  " })).sendTo).toBeNull();
    expect(toBody.business(businessSchema.parse({ ...business, sendTo: " https://testbusiness1.example/shop " })).sendTo).toBe("https://testbusiness1.example/shop");
    expect(fields(businessSchema.safeParse({ ...business, sendTo: "x".repeat(201) }))).toEqual([["sendTo", "validation.tooLong"]]);
    expect(audienceValues(null, { who: "Gift buyers", language: "en" })).toEqual({
      who: "Gift buyers",
      why: "",
      language: "en",
      dialect: "",
    });
    expect(voiceValues(null, { tones: ["warm"] })).toMatchObject({ tones: ["warm"], emoji: "", sample: "" });
    expect(productValues({ name: "Tote" })).toEqual({ ...product, description: "", difference: "" });
  });

  it("counts the required sections done", () => {
    const none = { business: false, products: false, audience: false, voice: false, goals: false, channels: false, rules: false };
    expect(requiredDone(none)).toEqual({ done: 0, of: 4 });
    // The optional sections do not count.
    expect(requiredDone({ ...none, business: true, voice: true, goals: true, rules: true })).toEqual({ done: 2, of: 4 });
  });

  it("adds a word once, trimmed, within the list's size", () => {
    expect(addWord(["handmade"], "  made   to order ", 10)).toEqual(["handmade", "made to order"]);
    expect(addWord(["handmade"], "Handmade", 10)).toEqual(["handmade"]);
    expect(addWord(["handmade"], "  ", 10)).toEqual(["handmade"]);
    expect(addWord(["a", "b"], "c", 2)).toEqual(["a", "b"]);
  });

  it("offers each channel once, except other and the one being edited", () => {
    const items = [
      { channel: "instagram", handle: "@a" },
      { channel: "other", handle: "Snapchat" },
    ];
    expect(freeChannels(items)).toEqual(["facebook", "tiktok", "linkedin", "website", "whatsapp_business", "other"]);
    expect(freeChannels(items, "instagram")).toContain("instagram");
  });
});
