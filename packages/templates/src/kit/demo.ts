import { type BusinessContact, placesOfAddress } from "./business.ts";
import type { ChatHours } from "./chat-hours.ts";
import type { StoreFacts } from "./facts.ts";
import { defaultSettings, readSettings, type TemplateDefinition } from "./template.ts";
import type { Localized } from "./localized.ts";

/**
 * The sample store a template is shown with before anyone has a store (docs/features/sites/demo.md):
 * each template brings its own, a business that suits it. Plain data: the stores app turns it into
 * what a store's pages are handed, through the same code as a real store's, so nothing here is
 * markup and nothing is sold. Prices are whole minor units of EGP, like every store's. Its pictures
 * are files kept with the package (`demo-pictures/<template>/<name>/`), named here once and pointed
 * at by the id `demoPictureId` makes from the name.
 */
export interface DemoProduct {
  slug: string;
  title: Localized;
  description: Localized;
  /** One of the demo's categories, by its slug. */
  category: string;
  /** One choice of each filter, by its index there. */
  specs: number[];
  price: number;
  compareAt: number | null;
  available: boolean;
  /** Days since it was added, for "newest". */
  age: number;
  /** Its picture, by its name in the demo's `pictures`. */
  picture: string;
  /** Its other pictures, after the first, by name. */
  more?: string[];
  /** One option at most; each value may cost more than the price (`extra`, minor units), and may have its own picture, shown first when it is chosen. */
  option?: { name: Localized; values: Array<{ label: Localized; extra: number; picture?: string }> };
}

/** Open every day but Friday, the same hours: what a sample store's contact page shows. */
const DEMO_WEEK: ChatHours = { days: { "0": [{ from: "10:00", to: "21:00" }], "1": [{ from: "10:00", to: "21:00" }], "2": [{ from: "10:00", to: "21:00" }], "3": [{ from: "10:00", to: "21:00" }], "4": [{ from: "10:00", to: "21:00" }], "5": [], "6": [{ from: "10:00", to: "21:00" }] } };

/**
 * A sample store's contact (docs/features/business-details.md): made-up values in the real shape,
 * its address shown, so a template's contact page and footer can be looked at whole. The email is
 * on a domain kept for examples, the numbers are no one's, and there is no map link: the sample
 * leads nobody anywhere real.
 */
export function demoContact(sample: { phone: string; email: string; governorate: string; area: string; street: string; landmark: string }): BusinessContact {
  const places = placesOfAddress("EG", { governorate: sample.governorate, area: sample.area, areaText: null });
  return { phone: sample.phone, whatsapp: sample.phone, email: sample.email, address: places ? { ...places, street: sample.street, landmark: sample.landmark, mapsLink: null } : null, hours: DEMO_WEEK };
}

export interface TemplateDemo {
  facts: StoreFacts;
  /** What the sample says over the template's defaults: the shared site content and the template's own texts. Checked by its schema. */
  settings: Record<string, unknown>;
  categories: Array<{ slug: string; name: Localized }>;
  filters: Array<{ name: Localized; choices: Localized[] }>;
  products: DemoProduct[];
  /** Every picture the sample shows, by name: its shape, and what it shows for someone who cannot see it. The logo is `logo`. A `model` is a 3D model (`model.glb` in its folder), named by a template's model setting. */
  pictures: Record<string, { kind: DemoPictureKind; alt: Localized }>;
  /** What is in the sample cart, so the cart and the checkout can be looked at: a product by its index, and its option's value by index. */
  cart: Array<{ product: number; quantity: number; value?: number }>;
  /** The one way the sample store delivers. */
  delivery: { name: Localized; cost: number; freeOver: number | null; time: Localized };
}

/** A sample picture's shape: a product's is square, a page's is wide, the logo square and small. A model is a 3D model, no picture. A film is a video a page's scroll plays, wide or tall, kept with its first picture. */
export type DemoPictureKind = "square" | "wide" | "logo" | "model" | "film" | "filmTall";

/** Goes up when the sample pictures change, so no browser keeps an old one: it is in their addresses. */
export const DEMO_PICTURE_VERSION = "demo-5";

/** Each shape's size and the files kept of it: the widths a store's public copies have, and for the logo its icons and share picture. */
export const DEMO_PICTURE_FILES: Record<DemoPictureKind, { width: number; height: number; names: string[] }> = {
  square: { width: 1024, height: 1024, names: ["320.webp", "640.webp", "1024.webp"] },
  wide: { width: 1600, height: 1000, names: ["320.webp", "640.webp", "1024.webp", "1600.webp"] },
  logo: { width: 512, height: 512, names: ["320.webp", "512.webp", "icon-32.png", "icon-180.png", "icon-192.png", "icon-512.png", "share.jpg"] },
  model: { width: 0, height: 0, names: ["model.glb"] },
  film: { width: 1280, height: 720, names: ["640.webp", "1280.webp", "video.mp4"] },
  filmTall: { width: 720, height: 1280, names: ["320.webp", "720.webp", "video.mp4"] },
};

/** A sample picture's id, made from its name (FNV-1a, 48 bits): the same every time, in the shape of a file's id, so a template's settings take it. */
export function demoPictureId(name: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const char of new TextEncoder().encode(name)) hash = BigInt.asUintN(64, (hash ^ BigInt(char)) * 0x100000001b3n);
  return `00000000-0000-4000-9000-${(hash & 0xffffffffffffn).toString(16).padStart(12, "0")}`;
}

/** Pounds as a price is kept: whole minor units. */
export const egp = (pounds: number): number => Math.round(pounds * 100);

/** Plain objects merged deep: what the sample says over the template's own defaults. */
function merged(base: unknown, over: unknown): unknown {
  const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!plain(base) || !plain(over)) return over;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) out[key] = merged(out[key], value);
  return out;
}

/** The sample store's settings in its template: the template's defaults with the sample's words, checked by its schema. Null: the sample does not fit it. */
export function demoSettings<S>(template: TemplateDefinition<S>): S | null {
  return readSettings(template, merged(defaultSettings(template), template.demo.settings), template.version);
}
