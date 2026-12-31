import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { BrandKits } from "@/modules/core/brand/brand.module";
import { areaLine } from "@orvistra/templates";
import { Briefs, BusinessDetails } from "@/modules/core/brief/brief.module";
import { endCard, Files, logoOverlay, type LogoSide, logoToShow, type MarkPalette, POST_DESIGNS, marksPalette, type MarkValues, POST_LAYOUT_DEFAULT, type PostLayout, withHeadline, withMarks } from "@/modules/core/files/files.module";
import type { PutOnOptionsDto } from "./put-on.dto";
import { catalogIdsIn, contentLanguage, END_CARD_SECONDS, type LeftOff, ON_ITEMS, ON_PLACE_DEFAULT, ON_PLACES, ON_TEXT_MAX, type OnChoice, type OnItem, type OnLanguage, type OnWhy, type PictureOn, shownAddress, shownNumber, type VideoOn, withCatalogIds } from "./put-on-rules";
import { TaskEvent } from "./team.events";

/** A text in the store's two languages. Empty where it has none. */
export interface OnText {
  en: string;
  ar: string;
}
/** A product as it can be written: its name, and the price its page shows now. */
export interface OnProductFacts {
  id: string;
  name: OnText;
  price: { now: OnText; was: OnText | null; from: boolean } | null;
}
/** A discount as it can be written: its offer in a line, and whether it still runs or is to start. */
export interface OnDiscountFacts {
  id: string;
  offer: OnText;
  state: "active" | "scheduled" | "over";
}
/** The catalog's side, registered by the module that owns products and discounts. */
export interface CatalogOnSource {
  product(workspaceId: string, productId: string): Promise<OnProductFacts | null>;
  discount(workspaceId: string, discountId: string): Promise<OnDiscountFacts | null>;
  offered(workspaceId: string): Promise<{ products: OnProductFacts[]; discounts: OnDiscountFacts[] }>;
}
/** The store's side: its public address (null while it is not public) and the number it takes orders on (`StoreOrderNumbers`). */
export type StoreOnSource = (workspaceId: string) => Promise<{ address: string | null; whatsapp: string | null }>;

/** How many products and discounts the Team chat is told when an id it wrote was not one. */
const NAMED_IN_HELP = 15;

/** A business's logo, as it is put on a picture. */
export interface OnLogo {
  main: Buffer;
  dark: Buffer | null;
}

/**
 * Reads what is put on a picture or a video, and puts it on (docs/features/ai-media.md, What goes
 * on). Each value from where it lives, every time: the logo, colours and fonts from the brand kit,
 * a product's name and price and a discount's offer from the store's catalog, the address from the
 * store (else the brief's link), the order number from the store, and the one free line from the
 * brief of the piece. A value that is not there is left off and said (`LeftOff`), never made up;
 * so is everything when the drawing itself fails, and the piece is kept as it was. The store and
 * its catalog build on this module, so they register their readers here at start; with none, what
 * they would give is left off. Never logs a value.
 */
@Injectable()
export class PutOn {
  private store: StoreOnSource | null = null;
  private catalog: CatalogOnSource | null = null;

  constructor(
    private readonly briefs: Briefs,
    private readonly details: BusinessDetails,
    private readonly brand: BrandKits,
    private readonly files: Files,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PutOn.name);
  }

  registerStore(source: StoreOnSource): void {
    this.store = source;
  }

  registerCatalog(source: CatalogOnSource): void {
    this.catalog = source;
  }

  /** The language a workspace's pieces are written in when none is chosen: its content's, Arabic unless that is English only. */
  async languageOf(workspaceId: string): Promise<OnLanguage> {
    const brief = await this.briefs.get(workspaceId).catch(() => null);
    return contentLanguage(brief?.audience?.language);
  }

  /** The workspace's logo as it is put on a picture: the one its pages show, and the one for dark backgrounds when there is one. Null: no logo. */
  async logo(workspaceId: string): Promise<OnLogo | null> {
    const logos = await this.files.logos(workspaceId);
    const shown = logoToShow(logos);
    const main = shown ? await this.files.pictureBytes(workspaceId, shown.id) : null;
    if (!main) return null;
    const dark = logos.dark ? await this.files.pictureBytes(workspaceId, logos.dark.id) : null;
    return { main: main.bytes, dark: dark?.bytes ?? null };
  }

  /** What a form offers now: only what this workspace has. */
  async options(workspaceId: string): Promise<PutOnOptionsDto> {
    const [logos, reach, offered, languageDefault] = await Promise.all([this.files.logos(workspaceId), this.reach(workspaceId), this.catalog?.offered(workspaceId) ?? { products: [], discounts: [] }, this.languageOf(workspaceId)]);
    return {
      items: [...ON_ITEMS],
      places: [ON_PLACE_DEFAULT, ...ON_PLACES.filter((place) => place !== ON_PLACE_DEFAULT)],
      designs: [...POST_DESIGNS],
      logo: logoToShow(logos) !== null,
      storeAddress: reach.address,
      whatsapp: reach.whatsapp,
      phone: reach.phone,
      address: reach.place,
      products: offered.products,
      discounts: offered.discounts.flatMap((discount) => (discount.state === "over" ? [] : [{ ...discount, state: discount.state }])),
      textMax: ON_TEXT_MAX,
      endSeconds: END_CARD_SECONDS,
      languageDefault,
    };
  }

  /**
   * What the Team chat wrote (a card's work, a plan), with a product or a discount it named by its
   * exact name given its id (`withCatalogIds`), and what it needs to put the rest right itself
   * (`help`): the store's products and discounts, each with its id. Never logs a value.
   */
  async named(workspaceId: string, written: unknown): Promise<{ written: unknown; help: string }> {
    const catalog = this.catalog;
    // The catalog is read only when something of it is to be put on, which most work has not.
    if (!catalog || !/"(price|productName|offer)\\*"/.test(JSON.stringify(written) ?? "")) return { written: withCatalogIds(written, { products: [], discounts: [], known: new Set() }), help: "" };
    const { products, discounts } = await catalog.offered(workspaceId);
    const asked = catalogIdsIn(written);
    // The list holds the newest: an id that is not among them is asked for by itself.
    const real = async (ids: readonly string[], listed: ReadonlyArray<{ id: string }>, find: (id: string) => Promise<unknown>) => (await Promise.all(ids.map(async (id) => (listed.some((each) => each.id === id) || (await find(id)) ? [id] : [])))).flat();
    const known = new Set([...(await real(asked.products, products, (id) => catalog.product(workspaceId, id))), ...(await real(asked.discounts, discounts, (id) => catalog.discount(workspaceId, id)))]);
    const list = (rows: ReadonlyArray<{ id: string; name: OnText }>) => rows.slice(0, NAMED_IN_HELP).map((row) => `${row.name.en || row.name.ar}${row.name.en && row.name.ar && row.name.en !== row.name.ar ? ` / ${row.name.ar}` : ""} = ${row.id}`).join("; ");
    const offers = discounts.map((discount) => ({ id: discount.id, name: discount.offer }));
    return {
      written: withCatalogIds(written, { products: products.map(({ id, name }) => ({ id, names: [name.en, name.ar] })), discounts: offers.map(({ id, name }) => ({ id, names: [name.en, name.ar] })), known }),
      help: [products.length > 0 ? `The store's products by name, with the id of each: ${list(products)}.` : "The store has no product, so no name or price can be put on.", offers.length > 0 ? `Its discounts: ${list(offers)}.` : "It has no discount, so no offer can be put on."].join("\n"),
    };
  }

  /** A picture with what was chosen put on it, and what was left off. `picture`: its place in its set, from 1. `post`: how the set's words are laid, and whether the logo is on it. */
  async onPicture(workspaceId: string, bytes: Buffer, on: PictureOn, picture: number, post: { layout: PostLayout; logo: boolean; size?: readonly [number, number] } = { layout: POST_LAYOUT_DEFAULT, logo: false }): Promise<{ bytes: Buffer; leftOff: LeftOff[] }> {
    const read = await this.valuesOf(workspaceId, on, picture);
    if (Object.keys(read.values).length === 0) return { bytes, leftOff: read.leftOff };
    try {
      const look = await this.look(workspaceId);
      const marks = { values: read.values, ...look, language: read.language };
      // A designed post makes room for the logo that is put on after it.
      const logo = on.place === "headline" && post.logo ? ((await this.logo(workspaceId))?.main ?? null) : null;
      return { bytes: on.place === "headline" ? await withHeadline(bytes, { ...marks, layout: post.layout, logo, picture, design: on.design ?? null, ...(post.size ? { size: post.size } : {}) }) : await withMarks(bytes, { ...marks, place: on.place === "corner" ? "corner" : "band" }), leftOff: read.leftOff };
    } catch (err) {
      this.logger.warn({ event: TaskEvent.marksNotPlaced, workspaceId, err }, "What was chosen was not put on a picture");
      return { bytes, leftOff: [...read.leftOff, ...this.notDrawn(read.drawn, picture)] };
    }
  }

  /**
   * The logo as it lies over a video of this size: a see-through picture of the whole frame with
   * the logo at its place (`LOGO_MARK`, as on a picture). Null when it was not chosen, there is
   * none or it could not be drawn; `leftOff` says which. `frame`: the video's first picture,
   * which says whether the logo for dark backgrounds is the one to use.
   */
  async videoLogo(workspaceId: string, on: VideoOn, video: { width: number; height: number; frame: Buffer; side?: LogoSide }): Promise<{ overlay: Buffer | null; leftOff: LeftOff[] }> {
    if (!on.logo) return { overlay: null, leftOff: [] };
    const logo = await this.logo(workspaceId);
    if (!logo) return { overlay: null, leftOff: [{ picture: null, item: "logo", why: "no_logo" }] };
    try {
      return { overlay: await logoOverlay(video.frame, { ...logo, side: video.side }, video.width, video.height), leftOff: [] };
    } catch (err) {
      this.logger.warn({ event: TaskEvent.logoNotPlaced, workspaceId, err }, "The logo was not put on a video");
      return { overlay: null, leftOff: [{ picture: null, item: "logo", why: "not_drawn" }] };
    }
  }

  /**
   * A video's end card at its size: the logo and what was chosen, centred on the brand's main
   * colour in its fonts. Null when there is none to show (not chosen, or nothing of what was
   * chosen exists: a card with nothing on it is no card) or it could not be drawn.
   */
  async videoEnding(workspaceId: string, on: VideoOn, video: { width: number; height: number }): Promise<{ picture: Buffer | null; leftOff: LeftOff[] }> {
    if (!on.end.on) return { picture: null, leftOff: [] };
    const read = await this.valuesOf(workspaceId, on.end, null);
    const logo = on.end.items.includes("logo") ? await this.logo(workspaceId) : null;
    const leftOff = [...read.leftOff, ...(on.end.items.includes("logo") && !logo ? [{ picture: null, item: "logo" as const, why: "no_logo" as const }] : [])];
    if (Object.keys(read.values).length === 0 && !logo) return { picture: null, leftOff };
    try {
      return { picture: await endCard({ width: video.width, height: video.height, values: read.values, logo, ...(await this.look(workspaceId)), language: read.language }), leftOff };
    } catch (err) {
      this.logger.warn({ event: TaskEvent.marksNotPlaced, workspaceId, err }, "A video's end card was not drawn");
      return { picture: null, leftOff: [...leftOff, ...this.notDrawn([...read.drawn, ...(logo ? (["logo"] as const) : [])], null)] };
    }
  }

  /** The brand's colours and fonts, as they are written with. */
  private async look(workspaceId: string): Promise<{ palette: MarkPalette; fonts: { heading: string | null; body: string | null } }> {
    const brand = await this.brand.facts(workspaceId);
    const of = (role: string) => brand.colors.find((color) => color.role === role)?.hex ?? null;
    return { palette: marksPalette({ main: of("main"), accent: of("accent"), background: of("background"), text: of("text") }), fonts: { heading: brand.headingFont, body: brand.bodyFont } };
  }

  /**
   * How the business is reached, as it would be drawn: the store's address while it is public,
   * else the brief's link when it is a web address; the order number (the store's, which is the
   * business's WhatsApp when the store has none of its own; with no store, the business's); the
   * business's phone; and where it is, in a line per language, only while it shows its address
   * (`BusinessDetails.public`: a private address gives nothing here).
   */
  private async reach(workspaceId: string): Promise<{ address: string | null; whatsapp: string | null; phone: string | null; place: OnText | null }> {
    const [store, brief, contact] = await Promise.all([this.store?.(workspaceId) ?? { address: null, whatsapp: null }, this.briefs.get(workspaceId).catch(() => null), this.details.public(workspaceId)]);
    return {
      address: shownAddress(store.address) ?? shownAddress(brief?.business?.sendTo),
      whatsapp: shownNumber(store.whatsapp ?? contact.whatsapp),
      phone: shownNumber(contact.phone),
      place: contact.address ? { en: areaLine(contact.address, "en"), ar: areaLine(contact.address, "ar") } : null,
    };
  }

  /** Every chosen item's value in the language drawn, and those that have none: what a piece made now would carry. The logo is not a value here: whoever draws reads it. */
  async valuesOf(workspaceId: string, choice: OnChoice, picture: number | null): Promise<{ language: OnLanguage; values: MarkValues; drawn: OnItem[]; leftOff: LeftOff[] }> {
    const language = choice.language ?? (await this.languageOf(workspaceId));
    const values: MarkValues = {};
    const leftOff: LeftOff[] = [];
    const drawn: OnItem[] = [];
    const off = (item: OnItem, why: OnWhy) => leftOff.push({ picture, item, why });
    const wants = (item: OnItem) => choice.items.includes(item);
    const said = (text: OnText) => text[language].trim() || text[language === "ar" ? "en" : "ar"].trim();

    if (wants("productName") || wants("price")) {
      const product = choice.productId && this.catalog ? await this.catalog.product(workspaceId, choice.productId) : null;
      if (wants("productName")) {
        const name = product ? said(product.name) : "";
        if (name) values.productName = name;
        else off("productName", "product_gone");
      }
      if (wants("price")) {
        if (!product) off("price", "product_gone");
        else if (!product.price) off("price", "no_price");
        else values.price = { now: product.price.now[language], was: product.price.was?.[language] ?? null, from: product.price.from };
      }
    }
    if (wants("offer")) {
      const discount = choice.discountId && this.catalog ? await this.catalog.discount(workspaceId, choice.discountId) : null;
      if (!discount) off("offer", "discount_gone");
      else if (discount.state === "over") off("offer", "discount_over");
      else values.offer = discount.offer[language];
    }
    if (wants("text") && choice.text) values.text = choice.text;
    if (wants("storeAddress") || wants("whatsapp") || wants("phone") || wants("address")) {
      const reach = await this.reach(workspaceId);
      if (wants("storeAddress")) {
        if (reach.address) values.storeAddress = reach.address;
        else off("storeAddress", "no_address");
      }
      if (wants("whatsapp")) {
        if (reach.whatsapp) values.whatsapp = reach.whatsapp;
        else off("whatsapp", "no_number");
      }
      if (wants("phone")) {
        if (reach.phone) values.phone = reach.phone;
        else off("phone", "no_phone");
      }
      if (wants("address")) {
        if (reach.place) values.place = reach.place[language];
        else off("address", "no_place");
      }
    }
    for (const item of choice.items) if (item !== "logo" && !leftOff.some((left) => left.item === item)) drawn.push(item);
    return { language, values, drawn, leftOff };
  }

  private notDrawn(items: readonly OnItem[], picture: number | null): LeftOff[] {
    return items.map((item) => ({ picture, item, why: "not_drawn" as const }));
  }
}
