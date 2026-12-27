/**
 * A template's sample store (`demo` on the template, docs/features/sites/demo.md) in the shapes
 * the API answers with, so a demo page is drawn by the same code as a real store's. Ids and
 * product keys are made here from places in the sample, the same every time. Pure.
 */
import { DEMO_PICTURE_FILES, DEMO_PICTURE_VERSION, type DemoPictureKind, demoPictureId, type DemoProduct, type PictureFacts, type TemplateDemo, type VideoFacts } from "@orvistra/templates";
import type { CardData, CatalogData, ProductData } from "../catalog-view";
import type { CartData, CartLineData, CartWayData } from "../cart-rules";

export const DEMO_CURRENCY = "EGP";
export const DEMO_MINOR_UNITS = 2;

/** An id of the shape the API's are, from a kind and a place: `00000000-0000-4000-8000-<kind><place>`. */
const idOf = (kind: number, ...places: number[]): string => `00000000-0000-4000-8000-${[kind, ...places].map((n) => n.toString(16).padStart(4, "0")).join("").padStart(12, "0").slice(-12)}`;
const CATEGORY = 1;
const FILTER = 2;
const CHOICE = 3;
const OPTION = 4;
const VALUE = 5;
const VARIANT = 6;
const LINE = 7;
const WAY = 8;

/** A product's key in its address: 8 hex digits, from its place. */
export const demoKey = (index: number): string => (index + 1).toString(16).padStart(8, "0");
export const demoIndexOf = (key: string): number => (/^[0-9a-f]{8}$/.test(key) ? parseInt(key, 16) - 1 : -1);
/** A filter's choice as a list's address names it (`filter:choice`). */
export const demoSpecPair = (filter: number, choice: number): string => `${idOf(FILTER, filter)}:${idOf(CHOICE, filter, choice)}`;

const isFilm = (kind: DemoPictureKind): boolean => kind === "film" || kind === "filmTall";

/** Every video the sample shows, by its id, with its kept files as a public store's copies: `video.mp4`, and its first picture at each width. */
export function demoVideoFacts(demo: TemplateDemo): Record<string, VideoFacts> {
  return Object.fromEntries(
    Object.entries(demo.pictures).flatMap(([name, { kind }]) => {
      if (!isFilm(kind)) return [];
      const { width, height, names } = DEMO_PICTURE_FILES[kind];
      return [[demoPictureId(name), { width, height, durationMs: 0, poster: { width, height }, copies: { version: DEMO_PICTURE_VERSION, names } }]];
    }),
  );
}

/** Every picture the sample shows, by its id, with its kept files as a public store's copies. */
export function demoPictureFacts(demo: TemplateDemo): Record<string, PictureFacts> {
  return Object.fromEntries(
    Object.entries(demo.pictures).flatMap(([name, { kind }]) => {
      if (kind === "model" || isFilm(kind)) return [];
      const { width, height, names } = DEMO_PICTURE_FILES[kind];
      return [[demoPictureId(name), { width, height, copies: { version: DEMO_PICTURE_VERSION, names } }]];
    }),
  );
}

/** Every 3D model the sample shows, by its id. */
export const demoModels = (demo: TemplateDemo): string[] => Object.entries(demo.pictures).flatMap(([name, { kind }]) => (kind === "model" ? [demoPictureId(name)] : []));

/** The sample picture an id names, or null: how the demo's picture route finds a file. */
export function demoPictureNamed(demo: TemplateDemo, fileId: string): { name: string; names: string[] } | null {
  const found = Object.entries(demo.pictures).find(([name]) => demoPictureId(name) === fileId);
  return found ? { name: found[0], names: DEMO_PICTURE_FILES[found[1].kind].names } : null;
}

const pictureOf = (demo: TemplateDemo, product: DemoProduct) => ({ fileId: demoPictureId(product.picture), alt: demo.pictures[product.picture]?.alt ?? { en: "", ar: "" } });

export function demoVariants(product: DemoProduct, index: number): ProductData["variants"] {
  const values: Array<{ extra: number; picture?: string }> = product.option?.values ?? [{ extra: 0 }];
  return values.map((value, at) => ({ id: idOf(VARIANT, index, at), valueIds: product.option ? [idOf(VALUE, index, at)] : [], price: product.price + value.extra, compareAt: at === 0 ? product.compareAt : null, available: product.available, pictureFileId: value.picture ? demoPictureId(value.picture) : null }));
}

/** The lowest a product sells at: what its card shows, and what a list sorts and narrows by. */
export const demoLowest = (product: DemoProduct, index: number): number => Math.min(...demoVariants(product, index).map((variant) => variant.price));

export function demoCard(demo: TemplateDemo, index: number): CardData {
  const product = demo.products[index]!;
  const prices = demoVariants(product, index).map((variant) => variant.price);
  return { id: idOf(VARIANT, index), key: demoKey(index), slug: product.slug, title: product.title, coverFileId: pictureOf(demo, product).fileId, coverAlt: pictureOf(demo, product).alt, price: Math.min(...prices), compareAt: product.compareAt, from: new Set(prices).size > 1, available: product.available, buyVariantId: product.option || !product.available ? null : idOf(VARIANT, index, 0) };
}

export function demoProduct(demo: TemplateDemo, index: number): ProductData {
  const product = demo.products[index]!;
  const category = demo.categories.find((item) => item.slug === product.category);
  return {
    id: idOf(VARIANT, index),
    key: demoKey(index),
    slug: product.slug,
    title: product.title,
    description: product.description,
    categories: category ? [{ slug: category.slug, name: category.name }] : [],
    options: product.option ? [{ id: idOf(OPTION, index), name: product.option.name, values: product.option.values.map((value, at) => ({ id: idOf(VALUE, index, at), label: value.label })) }] : [],
    variants: demoVariants(product, index),
    // Its own pictures, then those of its choices, each once.
    pictures: [...new Set([product.picture, ...(product.more ?? []), ...(product.option?.values ?? []).flatMap((value) => (value.picture ? [value.picture] : []))])].map((name) => ({ fileId: demoPictureId(name), alt: demo.pictures[name]?.alt ?? { en: "", ar: "" } })),
    specs: demo.filters.flatMap((filter, at) => {
      const chosen = product.specs.map((choice) => filter.choices[choice]).filter((label) => label !== undefined);
      return chosen.length > 0 ? [{ id: idOf(FILTER, at), name: filter.name, text: { en: chosen.map((label) => label.en).join(", "), ar: chosen.map((label) => label.ar).join("، ") }, number: null }] : [];
    }),
    sections: [],
    others: demo.products.flatMap((other, at) => (other.category === product.category && at !== index ? [demoCard(demo, at)] : [])),
    buyerFields: [],
    updatedAt: "2026-12-01T00:00:00.000Z",
    pictureFacts: demoPictureFacts(demo),
  };
}

export function demoCatalogOf(demo: TemplateDemo): CatalogData {
  return {
    currency: DEMO_CURRENCY,
    minorUnits: DEMO_MINOR_UNITS,
    products: demo.products.length,
    onSale: demo.products.filter((product) => product.compareAt !== null).length,
    categories: demo.categories.map((category, at) => ({ id: idOf(CATEGORY, at), slug: category.slug, name: category.name, products: demo.products.filter((product) => product.category === category.slug).length })),
    filters: demo.filters.map((filter, at) => ({ id: idOf(FILTER, at), name: filter.name, choices: filter.choices.map((label, choice) => ({ id: idOf(CHOICE, at, choice), label })) })),
  };
}

/** The sample cart, filled so the cart and the checkout can be looked at. Its sums are the sample's own: nothing is priced by an API. */
export function demoCartOf(demo: TemplateDemo): CartData {
  const lines = demo.cart.flatMap(({ product: index, quantity, value = 0 }): CartLineData[] => {
    const product = demo.products[index];
    const variant = product ? demoVariants(product, index)[value] : undefined;
    if (!product || !variant) return [];
    const chosen = product.option?.values[value];
    return [
      {
        id: idOf(LINE, index, value),
        productKey: demoKey(index),
        productSlug: product.slug,
        variantId: variant.id,
        title: product.title,
        options: product.option && chosen ? [{ name: product.option.name, value: chosen.label }] : [],
        answers: [],
        picture: demoPictureId(product.picture),
        quantity,
        state: "available",
        counted: quantity,
        unitPrice: variant.price,
        lineTotal: variant.price * quantity,
      },
    ];
  });
  const way: CartWayData = { id: idOf(WAY, 0), kind: "delivery", name: demo.delivery.name, cost: demo.delivery.cost, freeOver: demo.delivery.freeOver, deliveryTime: demo.delivery.time, pickupAddress: null };
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const shipping = way.freeOver !== null && subtotal >= way.freeOver ? 0 : way.cost;
  return {
    token: null,
    currency: DEMO_CURRENCY,
    minorUnits: DEMO_MINOR_UNITS,
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal,
    discount: null,
    code: null,
    ways: [way],
    way: way.id,
    shipping,
    total: subtotal + shipping,
    blocked: lines.length === 0 ? "empty" : null,
    chatOffered: false,
    onlinePayment: null,
    pictureFacts: demoPictureFacts(demo),
  };
}
