import { existsSync } from "node:fs";
import { join } from "node:path";
import { DEMO_PICTURE_FILES, templates } from "@orvistra/templates";
import { describe, expect, it } from "vitest";
import { decide } from "../request-path";
import { routeOf } from "../store-routes";
import { demoCart, demoCatalog, demoPageSize, demoProductByKey, demoProducts, demoShelves, demoSiteData } from "./demo-reads";
import { demoKey, demoSpecPair } from "./demo-store";
import { type ListQuery, NO_QUERY } from "../catalog-view";

const PICTURES = join(__dirname, "../../../../packages/templates/demo-pictures");
const nothing = async () => {
  throw new Error("the demo asks the API nothing");
};
const ask = (pathname: string, method = "GET") => decide({ host: "demo.stores.test", pathname, method }, "stores.test", { store: nothing, preview: nothing });
const all: ListQuery = NO_QUERY;

describe("the demo host (docs/features/sites/demo.md)", () => {
  it("opens the default template's sample store at its root", async () => {
    expect(await ask("/")).toMatchObject({ kind: "redirect", to: "/essential" });
  });

  it("places a template's pages in its language, the default at the root", async () => {
    expect(await ask("/showcase")).toMatchObject({ kind: "demo", pathname: "/demo/showcase/en" });
    expect(await ask("/showcase/ar/cart")).toMatchObject({ kind: "demo", pathname: "/demo/showcase/ar/cart" });
    expect(await ask("/essential/products/x-00000001")).toMatchObject({ kind: "demo" });
  });

  it("answers a sample picture at one address whatever the language", async () => {
    expect(await ask("/showcase/media/00000000-0000-4000-9000-000000000001/demo-5/640.webp")).toMatchObject({ kind: "demo", pathname: "/demo/showcase/media/00000000-0000-4000-9000-000000000001/demo-5/640.webp" });
  });

  it("answers a sample list for its page in the browser", async () => {
    expect(await ask("/showcase/api/products")).toMatchObject({ kind: "demo", pathname: "/demo/showcase/api/products" });
    expect(await ask("/bazaar/api/product")).toMatchObject({ kind: "demo", pathname: "/demo/bazaar/api/product" });
  });

  it("answers no other template", async () => {
    expect((await ask("/nope")).kind).not.toBe("demo");
  });

  it("acts on nothing: adding to the cart leads to the filled cart, and anything else sent is refused", async () => {
    expect(await ask("/showcase/ar/api/cart", "POST")).toMatchObject({ kind: "seeOther", to: "/showcase/ar/cart" });
    expect(await ask("/showcase/api/orders", "POST")).toMatchObject({ status: 403 });
  });

  it("has a cart and a checkout, and no pictures of its own", () => {
    expect(routeOf("/cart", "demo")).not.toBeNull();
    expect(routeOf("/checkout", "demo")).not.toBeNull();
  });
});

describe("every template's sample store, as the API would answer it", () => {
  for (const key of Object.keys(templates) as (keyof typeof templates)[]) {
    const { demo } = templates[key];

    it(`${key}: reads its site in its own template`, () => {
      expect(demoSiteData(key)).toMatchObject({ template: key, facts: demo.facts });
    });

    it(`${key}: lists every product a page at a time, and finds each by the key in its address`, () => {
      expect(demoProducts(key, all, null).total).toBe(demo.products.length);
      // A sample with a list has more than one page, so it shows its pages; the last page holds what is left, and one past it is the last.
      const size = demoPageSize(demo.products.length);
      const pages = Math.ceil(demo.products.length / size);
      if (templates[key].uses.products === "list") expect(pages).toBeGreaterThan(1);
      expect(demoProducts(key, all, null)).toMatchObject({ page: 1, pages, items: { length: Math.min(size, demo.products.length) } });
      expect(demoProducts(key, { ...all, page: pages }, null).items.length).toBe(demo.products.length - (pages - 1) * size);
      expect(demoProducts(key, { ...all, page: pages + 5 }, null).page).toBe(pages);
      const seen = Array.from({ length: pages }, (_, at) => demoProducts(key, { ...all, page: at + 1 }, null).items.map((card) => card.slug)).flat();
      expect(new Set(seen).size).toBe(demo.products.length);
      expect(demoCatalog(key).products).toBe(demo.products.length);
      expect(demoProductByKey(key, demoKey(0))?.slug).toBe(demo.products[0]!.slug);
      expect(demoProductByKey(key, demoKey(demo.products.length))).toBeNull();
      expect(demoProductByKey(key, "nope")).toBeNull();
    });

    it(`${key}: narrows by category, words, a filter's choice and price, and sorts by price`, () => {
      const category = demo.categories[0]!.slug;
      expect(demoProducts(key, all, category).items.map((card) => card.slug)).toEqual(demo.products.filter((product) => product.category === category).map((product) => product.slug));
      const first = demo.products[0]!;
      expect(demoProducts(key, { ...all, q: first.title.en.toUpperCase() }, null).items.map((card) => card.slug)).toContain(first.slug);
      expect(demoProducts(key, { ...all, q: "zzzz-nothing" }, null).total).toBe(0);
      const choice = first.specs[0]!;
      const filter = demo.filters.findIndex((item) => choice < item.choices.length);
      const narrowed = demoProducts(key, { ...all, spec: [demoSpecPair(filter, choice)] }, null).items;
      expect(narrowed.map((card) => card.slug)).toContain(first.slug);
      expect(narrowed.length).toBe(demo.products.filter((product) => product.specs.includes(choice)).length);
      const prices = demoProducts(key, { ...all, sort: "price_asc" }, null).items.map((card) => card.price ?? 0);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
      expect(demoProducts(key, { ...all, priceMax: "0" }, null).total).toBe(0);
    });

    it(`${key}: has a shelf per category and its offers, which are what its list calls on sale`, () => {
      const { shelves, offers } = demoShelves(key);
      expect(shelves.map((shelf) => shelf.category)).toEqual(demo.categories.map((category) => category.slug));
      for (const shelf of shelves) expect(shelf.items.length, shelf.category).toBeGreaterThan(0);
      expect(demoProducts(key, { ...all, sale: true }, null).total).toBe(demo.products.filter((product) => product.compareAt !== null).length);
      expect(offers.every((card) => card.compareAt !== null)).toBe(true);
      expect(demoCatalog(key).onSale).toBe(demo.products.filter((product) => product.compareAt !== null).length);
    });

    it(`${key}: keeps every file its pictures are served from`, () => {
      const missing = Object.entries(demo.pictures).flatMap(([name, { kind }]) => DEMO_PICTURE_FILES[kind].names.map((file) => `${key}/${name}/${file}`)).filter((path) => !existsSync(join(PICTURES, path)));
      expect(missing).toEqual([]);
    });

    it(`${key}: has a filled cart whose sums add up`, () => {
      const cart = demoCart(key);
      expect(cart.lines.length).toBe(demo.cart.length);
      expect(cart.blocked).toBeNull();
      expect(cart.subtotal).toBe(cart.lines.reduce((sum, line) => sum + line.lineTotal, 0));
      expect(cart.total).toBe(cart.subtotal + cart.shipping);
    });
  }
});
