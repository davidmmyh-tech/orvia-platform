import { briefShape, readBrief, readStoryboard, storyboardOfTask } from "./task-brief-rules";
import { contentLanguage, END_CARD_SECONDS, ON_ITEMS, ON_SHAPE, ON_TEXT_MAX, onPlacedNote, PICTURE_ON_ITEMS, readLeftOff, readPictureOn, readVideoOn, sameLeftOff, shownAddress, shownNumber, videoSeconds } from "./put-on-rules";
import { WRITES_NO_WORDS } from "@/modules/core/ai/ai.module";
import { PICTURE_NOTE } from "./design-rules";

const P = "7b0b6c0e-3a55-4c7e-9f3e-1d2f3a4b5c6d";
const D = "8c1c7d1f-4b66-4d8f-8a4f-2e3a4b5c6d7e";
const F = "9d2d8e2a-5c77-4e9a-9b5a-3f4b5c6d7e8f";

describe("what goes on a picture", () => {
  it("keeps only listed items, once each, in the list's order, with the place", () => {
    expect(readPictureOn({ items: ["price", "bogus", "offer", "price", "productName"], productId: P, discountId: D, place: "corner" })).toEqual({ items: ["productName", "offer", "price"], text: "", productId: P, discountId: D, language: null, place: "corner" });
    expect(readPictureOn({ items: ["storeAddress"], place: "middle" })!.place).toBe("headline");
  });

  it("never holds the logo: every campaign picture carries it already", () => {
    expect(PICTURE_ON_ITEMS).not.toContain("logo");
    expect(readPictureOn({ items: ["logo"] })).toBeNull();
    expect(readPictureOn({ items: ["logo", "whatsapp"] })!.items).toEqual(["whatsapp"]);
  });

  it("drops an item that names nothing to read: a price or a name with no product, an offer with no discount, a text with no words", () => {
    expect(readPictureOn({ items: ["price", "productName"] })).toBeNull();
    expect(readPictureOn({ items: ["price"], productId: "not-an-id" })).toBeNull();
    expect(readPictureOn({ items: ["offer", "whatsapp"], discountId: null })!.items).toEqual(["whatsapp"]);
    expect(readPictureOn({ items: ["text"], text: "   " })).toBeNull();
    // An id nothing uses is not kept.
    expect(readPictureOn({ items: ["whatsapp"], productId: P, discountId: D, text: "Hi" })).toMatchObject({ productId: null, discountId: null, text: "" });
  });

  it("cuts the free line to its length, on one line", () => {
    const on = readPictureOn({ items: ["text"], text: `  Order\n now ${"x".repeat(100)}` })!;
    expect(on.text.startsWith("Order now x")).toBe(true);
    expect(on.text).toHaveLength(ON_TEXT_MAX);
  });

  it("reads nothing as nothing, a language only from the list, and what it built as itself", () => {
    for (const raw of [null, undefined, "band", [], { items: [] }, { items: "price" }]) expect(readPictureOn(raw)).toBeNull();
    expect(readPictureOn({ items: ["whatsapp"], language: "fr" })!.language).toBeNull();
    const on = readPictureOn({ items: ["text", "price"], text: "Eid offer", productId: P, language: "ar", place: "corner" })!;
    expect(readPictureOn(on)).toEqual(on);
  });
});

describe("what goes on a video", () => {
  const NO_END = { on: false, items: [], text: "", productId: null, discountId: null, language: null };

  it("carries the logo and no end card when nothing is said", () => {
    expect(readVideoOn(undefined, { loop: false })).toEqual({ logo: true, end: NO_END });
    expect(readVideoOn({}, { loop: false })).toEqual({ logo: true, end: NO_END });
  });

  it("a video that loops has no end card whatever was written, and no logo unless asked for", () => {
    const end = { on: true, items: ["logo", "storeAddress"] };
    expect(readVideoOn(undefined, { loop: true })).toEqual({ logo: false, end: NO_END });
    expect(readVideoOn({ end }, { loop: true })).toEqual({ logo: false, end: NO_END });
    expect(readVideoOn({ logo: true, end }, { loop: true })).toEqual({ logo: true, end: NO_END });
  });

  it("a video made before this existed reads as the bare video it is", () => {
    expect(readVideoOn(undefined, { loop: false, made: true })).toEqual({ logo: false, end: NO_END });
    // One that says what goes on it is read as it says.
    expect(readVideoOn({ logo: true }, { loop: false, made: true }).logo).toBe(true);
  });

  it("an end card may hold the logo and every other item; with nothing on it, it is off", () => {
    expect(readVideoOn({ logo: false, end: { on: true, items: [...ON_ITEMS].reverse(), productId: P, discountId: D, text: "Order today" } }, { loop: false })).toEqual({ logo: false, end: { on: true, items: [...ON_ITEMS], text: "Order today", productId: P, discountId: D, language: null } });
    expect(readVideoOn({ end: { on: true, items: [] } }, { loop: false }).end).toEqual(NO_END);
    expect(readVideoOn({ end: { on: true, items: ["price"] } }, { loop: false }).end).toEqual(NO_END);
    // Items written with the card switched off are kept for when it is switched on again, and no card is made.
    expect(readVideoOn({ end: { on: false, items: ["logo"] } }, { loop: false }).end).toMatchObject({ on: false, items: ["logo"] });
    // The model may leave "on" out: a card with items is a card.
    expect(readVideoOn({ end: { items: ["logo"] } }, { loop: false }).end.on).toBe(true);
  });

  it("is as long as its clips, and its end card when it has one", () => {
    const on = readVideoOn({ end: { on: true, items: ["logo"] } }, { loop: false });
    expect(END_CARD_SECONDS).toBe(3);
    expect(videoSeconds(3, 5, on)).toBe(18);
    expect(videoSeconds(3, 5, readVideoOn(undefined, { loop: false }))).toBe(15);
    expect(videoSeconds(3, 5, readVideoOn({ end: { on: false, items: ["logo"] } }, { loop: false }))).toBe(15);
    expect(videoSeconds(1, 5, null)).toBe(5);
  });
});

describe("briefs carry what goes on", () => {
  it("a Designer's picture keeps its `on`, and one with none has null", () => {
    const brief = readBrief("designer", { pictures: [{ shows: "The set on a table", on: { items: ["price", "offer", "productName"], productId: P, discountId: D } }, { shows: "The beans" }] }, { files: null, plan: true })!;
    expect(brief.pictures![0]!.on).toEqual({ items: ["productName", "offer", "price"], text: "", productId: P, discountId: D, language: null, place: "headline" });
    expect(brief.pictures![1]!.on).toBeNull();
    // What it built reads as itself: what is stored is what the reader made.
    expect(readBrief("designer", brief, { files: null, plan: true })).toEqual(brief);
  });

  it("a brief kept before this still reads: a picture with nothing on, a video with its logo, a made video bare", () => {
    expect(readBrief("designer", { pictures: [{ shows: "The cup", product: null, photos: [], format: "tall" }] }, { files: null, plan: true })!.pictures![0]).toMatchObject({ shows: "The cup", on: null });
    const old = { shape: "tall", loop: false, note: "", scenes: [{ kind: "picture", fileId: F, line: "" }] };
    expect(readStoryboard(old, { files: null })!.on).toEqual({ logo: true, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } });
    expect(readStoryboard({ ...old, loop: true }, { files: null })!.on.logo).toBe(false);
    const task = { brief: { video: old }, sourceFileIds: [F], what: "", format: "tall", scenes: null, sceneFileId: null };
    expect(storyboardOfTask(task as never, true)!.on.logo).toBe(false);
    expect(storyboardOfTask(task as never, false)!.on.logo).toBe(true);
  });

  it("a storyboard keeps its `on`, and a loop drops the end card", () => {
    const board = { shape: "wide", loop: false, note: "", scenes: [{ kind: "picture", fileId: F, line: "" }], on: { logo: true, end: { on: true, items: ["logo", "storeAddress"] } } };
    expect(readStoryboard(board, { files: null })!.on).toEqual({ logo: true, end: { on: true, items: ["logo", "storeAddress"], text: "", productId: null, discountId: null, language: null } });
    expect(readStoryboard({ ...board, loop: true }, { files: null })!.on.end.on).toBe(false);
  });
});

describe("what is drawn of an address and a number", () => {
  it("draws a web address without its scheme, www and last slash", () => {
    expect(shownAddress("https://www.aroma.example.com/")).toBe("aroma.example.com");
    expect(shownAddress("http://aroma.example.com/eid/")).toBe("aroma.example.com/eid");
    expect(shownAddress("aroma.example.com")).toBe("aroma.example.com");
  });

  it("draws nothing for what is not a web address, or one too long to read", () => {
    for (const value of [null, undefined, "", "12 Tahrir St, Cairo", "call us", "mailto:a@example.com", "localhost", `https://example.com/${"a".repeat(60)}`]) expect(shownAddress(value)).toBeNull();
  });

  it("draws a number as it is dialled, and none for what is not one", () => {
    expect(shownNumber("+20 100 123 4567")).toBe("+20\u00a0100\u00a0123\u00a04567");
    expect(shownNumber("+20227354433")).toBe("+20\u00a02\u00a02735\u00a04433");
    expect(shownNumber("0100-123-4567")).toBe("01001234567");
    for (const value of [null, undefined, "", "n/a", "12"]) expect(shownNumber(value)).toBeNull();
  });
});

describe("what was left off", () => {
  it("reads only whole, listed entries", () => {
    expect(readLeftOff([{ picture: 2, item: "price", why: "no_price" }, { picture: null, item: "logo", why: "no_logo" }, { item: "price", why: "because" }, { item: "banner", why: "no_logo" }, "x", { picture: 0, item: "offer", why: "discount_over" }])).toEqual([
      { picture: 2, item: "price", why: "no_price" },
      { picture: null, item: "logo", why: "no_logo" },
      { picture: null, item: "offer", why: "discount_over" },
    ]);
    for (const raw of [null, undefined, {}, "x"]) expect(readLeftOff(raw)).toEqual([]);
  });

  it("knows the same entry", () => {
    expect(sameLeftOff({ picture: null, item: "logo", why: "no_logo" }, { picture: null, item: "logo", why: "no_logo" })).toBe(true);
    expect(sameLeftOff({ picture: 1, item: "logo", why: "no_logo" }, { picture: 2, item: "logo", why: "no_logo" })).toBe(false);
  });
});

describe("the language a piece is written in", () => {
  it("is Arabic unless the workspace's content is English only", () => {
    expect(contentLanguage("en")).toBe("en");
    for (const language of ["ar", "both", null, undefined]) expect(contentLanguage(language)).toBe("ar");
  });
});

describe("what the team is told", () => {
  it("the Team chat: what may go on, from which source, and that it never writes a value", () => {
    expect(briefShape()).toContain(ON_SHAPE);
    expect(ON_SHAPE).toContain("never drawn by a model");
    expect(ON_SHAPE).toContain("never write a price, an offer, a name, an address or a number yourself");
    expect(ON_SHAPE).toContain(`at most ${String(ON_TEXT_MAX)} characters`);
    expect(ON_SHAPE).toContain(`for ${String(END_CARD_SECONDS)} seconds`);
    expect(ON_SHAPE).toContain("A video that loops has no end card");
    for (const item of ON_ITEMS) expect(ON_SHAPE).toContain(`"${item}"`);
  });

  it("the Designer: the place is left calm, and no fact is ever a drawn word", () => {
    expect(onPlacedNote("band")).toContain("a band across the bottom");
    expect(onPlacedNote("headline")).toContain("write none of its words");
    expect(onPlacedNote("corner")).toContain("a card in a bottom corner");
    for (const place of ["band", "corner"] as const) expect(onPlacedNote(place)).toContain("put on it afterwards");
    expect(PICTURE_NOTE).toContain(WRITES_NO_WORDS);
    // Words the person asks for have one place: the free line, never what a piece shows.
    expect(ON_SHAPE).toContain('words the person wants on one go in "text"');
    expect(ON_SHAPE).toContain("a longer text is not possible");
  });
});
