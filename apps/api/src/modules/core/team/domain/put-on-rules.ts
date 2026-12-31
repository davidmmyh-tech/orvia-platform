/**
 * What may be put on a picture or a video after it is made (docs/features/ai-media.md, What goes
 * on; decided 2026-12-25, the owner: "everything is derived from the identity, logo added, other
 * data can be added if needed"). A small closed list of items, each with one source of truth; the
 * choice is made in the brief (the Team chat's, or a person's in a form), shown before anything is
 * made, and what is chosen is written by plain image and video work, never drawn by a model. A
 * value that is missing is left off and said (`LeftOff`), never made up. Pure, so each rule is
 * tested alone; the values themselves are read by `PutOn`.
 */
import { POST_DESIGN_NOTES, POST_DESIGNS, type PostDesign } from "@/modules/core/files/files.module";
import { readableNumber } from "@orvistra/templates";
import { z } from "zod";
import { type Drop, dropAt } from "@/modules/core/ai/ai.module";

/**
 * Everything that can be put on, in the order it is drawn. Each has one source:
 * `logo` the brand kit's main logo; `productName` the catalog's product, in the language drawn;
 * `offer` a discount of the store, worded by one function from its own facts; `price` the price
 * the store's page shows for the product, with the old one crossed out where the store shows one;
 * `text` the one free line, drawn as written; `storeAddress` the store's public address, else the
 * brief's link; `whatsapp` the number the store takes orders on (its own, else the business's
 * WhatsApp); `phone` the business's phone; `address` where the business is, as one short line
 * (its area and governorate), only while the business shows its address (business-details.md).
 */
export const ON_ITEMS = ["logo", "productName", "offer", "price", "text", "storeAddress", "whatsapp", "phone", "address"] as const;
export type OnItem = (typeof ON_ITEMS)[number];
/** What a picture's band may hold: everything but the logo, which is on every campaign picture already, at its own place (`LOGO_MARK`). */
export const PICTURE_ON_ITEMS = ON_ITEMS.filter((item) => item !== "logo");
/** Where it sits on a picture: a headline written large straight on it, laid as the campaign's look says (campaign-styles.ts), a band across the bottom, or a card in the bottom corner at the end of the line. */
export const ON_PLACES = ["headline", "band", "corner"] as const;
export type OnPlace = (typeof ON_PLACES)[number];
export const ON_PLACE_DEFAULT: OnPlace = "headline";
/** The languages it is drawn in. `ar` is Egyptian Arabic for the platform's own words; a value is drawn as its source has it. */
export const ON_LANGUAGES = ["ar", "en"] as const;
export type OnLanguage = (typeof ON_LANGUAGES)[number];
/** The longest free line: the only text a person or the Team chat writes. */
export const ON_TEXT_MAX = 60;
/** How long a video's end card is shown after its last scene, in seconds. */
export const END_CARD_SECONDS = 3;

/** Why an item that was chosen is not on the piece. A key, worded by the app. */
export const ON_WHYS = ["no_logo", "no_address", "no_number", "no_phone", "no_place", "product_gone", "no_price", "discount_gone", "discount_over", "not_drawn"] as const;
export type OnWhy = (typeof ON_WHYS)[number];
/** One item that was chosen and left off. `picture`: which picture of a set, from 1; null for a video. */
export interface LeftOff {
  picture: number | null;
  item: OnItem;
  why: OnWhy;
}

/** What is chosen to go on, and what it names. */
export interface OnChoice {
  items: OnItem[];
  /** The free line, for `text`. */
  text: string;
  /** The catalog's product `productName` and `price` read. */
  productId: string | null;
  /** The store's discount `offer` reads. */
  discountId: string | null;
  /** Null: the language of the workspace's content. */
  language: OnLanguage | null;
}
/** What goes on one picture, and where. */
export interface PictureOn extends OnChoice {
  place: OnPlace;
  /** The design a designed post (`headline`) is laid in, when one was picked. Left out: the campaign's look gives its own, in turn (`layoutOf`). */
  design?: PostDesign;
}
/** What goes on a video: the logo in its corner for the whole of it, and an end card after its last scene. */
export interface VideoOn {
  logo: boolean;
  end: OnChoice & { on: boolean };
}

const uuid = z.uuid();
const idOf = (value: unknown): string | null => (typeof value === "string" && uuid.safeParse(value).success ? value : null);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A choice from what was written or stored: only listed items, each once, in the list's order; one that names nothing to read (an offer with no discount, a price or a name with no product, a text with no words) is dropped, and told (`drop`). The logo asked for on a picture is not told: it is on every picture already. */
function readChoice(raw: Record<string, unknown>, allowed: readonly OnItem[], drop?: Drop): OnChoice {
  const written = typeof raw.text === "string" ? raw.text.replace(/\s+/g, " ").trim() : "";
  const text = written.slice(0, ON_TEXT_MAX).trim();
  const productId = idOf(raw.productId);
  const discountId = idOf(raw.discountId);
  const asked = new Set(Array.isArray(raw.items) ? raw.items : []);
  const items = allowed.filter((item) => asked.has(item) && (item === "text" ? text !== "" : item === "offer" ? discountId !== null : item === "price" || item === "productName" ? productId !== null : true));
  const needs = (...names: OnItem[]) => names.some((name) => items.includes(name));
  if (drop) {
    const say = (path: string, code: string, fix: string) => drop({ part: "put_on", path, code, fix });
    const lostNames = (["productName", "price"] as const).filter((item) => asked.has(item) && !items.includes(item) && allowed.includes(item));
    if (lostNames.length > 0) say("productId", "no_product", `${lostNames.map((item) => `"${item}"`).join(" and ")} ${lostNames.length > 1 ? "need" : "needs"} "productId", the id of a product of the store, copied whole`);
    if (asked.has("offer") && !items.includes("offer")) say("discountId", "no_discount", '"offer" needs "discountId", the id of a discount of the store, copied whole');
    if (asked.has("text") && !items.includes("text")) say("text", "no_text", '"text" is among the items and there is no line in "text"');
    if (items.includes("text") && written.length > ON_TEXT_MAX) say("text", "text_too_long", `"text" is at most ${String(ON_TEXT_MAX)} characters: write a line that fits`);
    if ([...asked].some((item) => item !== "logo" && !(allowed as readonly unknown[]).includes(item))) say("items", "unknown_item", `an item that does not exist. The items are ${allowed.map((item) => `"${item}"`).join(", ")}`);
  }
  return { items, text: needs("text") ? text : "", productId: needs("price", "productName") ? productId : null, discountId: needs("offer") ? discountId : null, language: (ON_LANGUAGES as readonly unknown[]).includes(raw.language) ? (raw.language as OnLanguage) : null };
}

/** What goes on a picture, or null when nothing does. Reading what it returned gives it back unchanged. */
export function readPictureOn(raw: unknown, drop?: Drop): PictureOn | null {
  if (!isObject(raw)) return null;
  const choice = readChoice(raw, PICTURE_ON_ITEMS, drop);
  if (choice.items.length === 0) return null;
  const place = (ON_PLACES as readonly unknown[]).includes(raw.place) ? (raw.place as OnPlace) : ON_PLACE_DEFAULT;
  const design = place === "headline" && (POST_DESIGNS as readonly unknown[]).includes(raw.design) ? (raw.design as PostDesign) : null;
  if (drop && typeof raw.design === "string" && raw.design !== "" && design === null && place === "headline") drop({ part: "put_on", path: "design", code: "unknown_design", fix: `"design" is one of ${POST_DESIGNS.map((id) => `"${id}"`).join(", ")}, or left out` });
  return { ...choice, place, ...(design ? { design } : {}) };
}

const NO_END: VideoOn["end"] = { on: false, items: [], text: "", productId: null, discountId: null, language: null };

/**
 * What goes on a video. Left out, the logo is on (every video carries it, as every campaign
 * picture does) and there is no end card. A video that loops has no end card, whatever was
 * written, and its logo is off unless asked for: it plays round and round in a store's page,
 * which shows the logo itself. `made`: a storyboard that says nothing of it is one of a video
 * already made before this existed, and reads as the bare video it is.
 */
export function readVideoOn(raw: unknown, context: { loop: boolean; made?: boolean; drop?: Drop }): VideoOn {
  if (!isObject(raw)) return { logo: !context.loop && !context.made, end: NO_END };
  const end = isObject(raw.end) && !context.loop ? readChoice(raw.end, ON_ITEMS, dropAt(context.drop, "end")) : null;
  return { logo: typeof raw.logo === "boolean" ? raw.logo : !context.loop, end: end && end.items.length > 0 ? { ...end, on: raw.end !== null && (raw.end as Record<string, unknown>).on !== false } : NO_END };
}

/** What a product or a discount can be named by, as `withCatalogIds` is given it. */
export interface OnNamed {
  id: string;
  names: readonly string[];
}
const nameKey = (name: string): string => name.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
/** The one that bears exactly this name, or null: none does, or more than one, which is a guess. */
const namedOnce = (all: readonly OnNamed[], name: unknown): string | null => {
  if (typeof name !== "string" || name.trim() === "") return null;
  const found = all.filter((each) => each.names.some((own) => own.trim() !== "" && nameKey(own) === nameKey(name)));
  return found.length === 1 ? found[0]!.id : null;
};

/**
 * What the Team chat wrote, with a product or a discount named by its exact name given its id
 * (stage 12: a price was lost because the id written was the product's name). Certain only: one
 * product of the store bears that name. A picture that puts on a name or a price and names no id
 * takes the product the picture itself says it shows. An id the store does not have (`known`) is
 * taken out, so it is told as missing now and not found gone when the piece is made. Anything else
 * is left as written. A line written out under "text" and not listed among the items is listed: it
 * was written to be put on (three of the real models' end cards, the same day). Works on whatever holds an `on`: a picture's, a video's end card, in a
 * storyboard, a brief or a plan, also a brief written as a text of JSON (`WRITTEN_AS_JSON`).
 */
export function withCatalogIds(written: unknown, catalog: { products: readonly OnNamed[]; discounts: readonly OnNamed[]; known: ReadonlySet<string> }): unknown {
  const idFor = (value: unknown, all: readonly OnNamed[], shown: string | null): string | null => (idOf(value) !== null ? (catalog.known.has(value as string) ? (value as string) : null) : (namedOnce(all, value) ?? (value === null || value === undefined || value === "" ? namedOnce(all, shown) : null)));
  const choice = (raw: Record<string, unknown>, shown: string | null): Record<string, unknown> => {
    const listed: unknown[] = Array.isArray(raw.items) ? raw.items : [];
    const items = typeof raw.text === "string" && raw.text.trim() !== "" && !listed.includes("text") ? [...listed, "text"] : listed;
    return {
      ...raw,
      items,
      ...(items.includes("price") || items.includes("productName") ? { productId: idFor(raw.productId, catalog.products, shown) } : {}),
      ...(items.includes("offer") ? { discountId: idFor(raw.discountId, catalog.discounts, null) } : {}),
    };
  };
  const walk = (value: unknown, shown: string | null): unknown => {
    if (Array.isArray(value)) return value.map((each) => walk(each, shown));
    if (!isObject(value)) return value;
    const one = Array.isArray(value.products) && value.products.length === 1 ? value.products[0] : null;
    const own = typeof value.product === "string" && value.product.trim() !== "" ? value.product : typeof one === "string" ? one : isObject(one) && typeof one.name === "string" ? one.name : shown;
    return Object.fromEntries(
      Object.entries(value).map(([key, each]) => {
        if (key === "on" && isObject(each)) return [key, { ...choice(each, own), ...(isObject(each.end) ? { end: choice(each.end, own) } : {}) }];
        return [key, walk(WRITTEN_AS_JSON.has(key) ? jsonIn(each) : each, own)];
      }),
    );
  };
  return walk(written, null);
}

/** The ids of products and discounts named in it: what `withCatalogIds` must know to be the store's. */
export function catalogIdsIn(written: unknown): { products: string[]; discounts: string[] } {
  const products = new Set<string>();
  const discounts = new Set<string>();
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!isObject(value)) return;
    for (const [key, each] of Object.entries(value)) {
      if (key === "productId" && idOf(each)) products.add(each as string);
      else if (key === "discountId" && idOf(each)) discounts.add(each as string);
      else walk(WRITTEN_AS_JSON.has(key) ? jsonIn(each) : each);
    }
  };
  walk(written);
  return { products: [...products], discounts: [...discounts] };
}

/** The keys that hold an object and may come as a text of JSON. Any other text is words, whatever they look like. */
const WRITTEN_AS_JSON = new Set(["brief", "video", "storyboard"]);

/** An object written as a text of JSON (seen 2026-12-26: a video's brief), read; anything else as it is. */
export function jsonIn(value: unknown): unknown {
  if (typeof value !== "string" || !/^\s*\{/.test(value)) return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/** How long a video is, in seconds: a clip per scene, and its end card when it has one. One answer, for the hold, the sound, the file and what a channel checks. */
export const videoSeconds = (scenes: number, clipSeconds: number, on: Pick<VideoOn, "end"> | null | undefined): number => scenes * clipSeconds + (on?.end.on ? END_CARD_SECONDS : 0);

/** The language a workspace's pieces are written in, from its content's language (the brief's): Arabic unless that is English only. */
export const contentLanguage = (language: string | null | undefined): OnLanguage => (language === "en" ? "en" : "ar");

/** What was left off a draft, as it was stored: only whole, listed entries. */
export function readLeftOff(raw: unknown): LeftOff[] {
  return (Array.isArray(raw) ? raw : []).flatMap((each): LeftOff[] => {
    if (!isObject(each) || !(ON_ITEMS as readonly unknown[]).includes(each.item) || !(ON_WHYS as readonly unknown[]).includes(each.why)) return [];
    return [{ picture: typeof each.picture === "number" && Number.isInteger(each.picture) && each.picture >= 1 ? each.picture : null, item: each.item as OnItem, why: each.why as OnWhy }];
  });
}

/** The same item left off for the same reason, on the same picture. */
export const sameLeftOff = (a: LeftOff, b: LeftOff): boolean => a.picture === b.picture && a.item === b.item && a.why === b.why;

/** A web address as it is drawn: without its scheme, `www.` and a trailing slash. Null when it is not one (a street address, a sentence) or is too long to read on a picture. */
export function shownAddress(value: string | null | undefined): string | null {
  const said = (value ?? "").trim();
  if (said === "" || /\s/.test(said)) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(said) ? said : `https://${said}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || url.username !== "" || url.password !== "") return null;
  const shown = `${url.hostname.replace(/^www\./i, "")}${url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "")}`;
  return shown.length <= ON_ADDRESS_MAX ? shown : null;
}
/** The longest address drawn: past it the line would be too small to read. */
export const ON_ADDRESS_MAX = 48;

/** A phone number as it is drawn: the digits a person dials, with their `+`, in the groups a store's pages show (`readableNumber`). Null when there is none. */
export const shownNumber = (value: string | null | undefined): string | null => {
  const digits = (value ?? "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 6 ? readableNumber(digits) : null;
};

/** What the Team chat is told of it, with the brief's shape (`BRIEF_SHAPE`): what it may put on, and that it never writes a value. */
export const ON_SHAPE = [
  `"on" is what is put on a piece after it is made, by plain image work from the business's own data, never drawn by a model: use it only when it serves the piece, and never write a price, an offer, a name, an address or a number yourself. Its items: ${PICTURE_ON_ITEMS.map((item) => `"${item}"`).join(", ")}; a video's end card may also hold "logo". "productName" and "price" read the store's product named by "productId", "offer" the store's discount named by "discountId": each an id you read from the store's products or discounts, copied whole; with none read, leave the item out. "storeAddress", "whatsapp", "phone" and "address" (where the business is, in a line, only if it shows its address) are the business's own. "text" is the one line you may write yourself ("text", at most ${String(ON_TEXT_MAX)} characters, in the language of the goal): a call to act or the occasion, never a fact that has a source. No picture or video has words drawn in it by a model, so words the person wants on one go in "text", as they wrote them, and never in what a piece shows; when theirs are longer, say plainly that a longer text is not possible and offer a line that fits. What the business does not have is left off and said to the person.`,
  `- on a picture: "on": {"items": [...], "place": "${ON_PLACES.join('" or "')}", "productId": id, "discountId": id, "text": "..."}; the logo is put on every picture already, so it is not an item there. "headline" is a designed post and right for most: the picture goes in a shaped window and "text" is written large beside it on the brand's colour, in a layout that suits the campaign's look, with the product's name above it, the price under it, the offer on a sticker and how to reach the business along the bottom. Write that line as a headline, 2 to 6 words a person reads at a glance, and choose at most two more items: a post that says one thing is read, one that says five is not; none of the others is needed, and a post with its headline alone is a good post. With "headline", pick the post's design in "design", the one that suits the product and what the post says: ${POST_DESIGNS.map((id) => `"${id}" (${POST_DESIGN_NOTES[id]})`).join("; ")}. The first picture of a campaign is always its opening post, in the design "type" whatever is written for it: give it a headline that says the campaign's idea or its occasion, and name no product for it. Give the other pictures of a campaign two or three different designs, so its posts are not all alike (each also gets its own angle on the product and its ground, by itself), and say in your answer in plain words how the posts will look, never a design's id. When the person names or describes a design, use it. "band" is for a picture that has to stay whole with several facts under it, "corner" for one that has to stay whole with a small card. Use one place for the whole campaign.`,
  `- on a video: "on": {"logo": true or false, "end": {"on": true, "items": [...], "productId": id, "discountId": id, "text": "..."}}: the logo sits in the corner for the whole video (on unless you say false), and "end" is a card shown for ${String(END_CARD_SECONDS)} seconds after the last scene, in the brand's colours and fonts. A video that loops has no end card.`,
].join("\n");

/** Said to the Designer for a decided picture that has something put on it (`briefNote`): the room it needs, and that none of it is drawn. */
export const onPlacedNote = (place: OnPlace): string =>
  place === "headline"
    ? "it is laid out afterwards as a designed post, the picture cut to a window with its headline beside it: write none of its words, keep the one subject whole in the middle of the picture and put nothing that matters near an edge"
    : place === "band"
    ? "facts are put on it afterwards in a band across the bottom fifth: keep that part calm and plain, with nothing of the product and no face there"
    : "facts are put on it afterwards on a card in a bottom corner: keep the bottom third calm and plain, with nothing of the product and no face there";
