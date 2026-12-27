import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultSettings, readSettings, type StoreFacts, templates } from "../../index.ts";
import type { CatalogView, ProductCardView, ShelfView } from "../../kit/catalog.ts";
import { shop } from "../../test-catalog.ts";
import { views, type ViewProps } from "../../view.ts";
import type { BazaarSettings } from "../schema.ts";
import { blocksOf } from "./home.tsx";

const facts: StoreFacts = { name: "Test Business 1", offer: "Test goods.", logo: { main: null, dark: null }, colors: { main: "#0A7F5B", accent: null, background: null, text: null }, fonts: { heading: null, body: null }, channels: [], country: "EG", languages: ["en"], defaultLanguage: "en" };
const card = (n: number, more: Partial<ProductCardView> = {}): ProductCardView => ({ ...shop.featured[0]!, href: `/products/test-${String(n)}`, title: `Test item ${String(n)}`, available: true, saving: "", quickBuy: null, ...more });
const shelf = (name: string, ...items: ProductCardView[]): ShelfView => ({ label: name, href: `/categories/${name}`, items });

function render(catalog: Partial<CatalogView>, home: unknown = {}): string {
  return renderToStaticMarkup(
    <views.bazaar.Page
      settings={readSettings(templates.bazaar, { home }, templates.bazaar.version) ?? defaultSettings(templates.bazaar)}
      facts={facts}
      language="en"
      page="home"
      catalog={{ ...shop, ...catalog }}
      custom={null}
      menu={[]}
      address={(path: string) => path}
      alternates={[]}
      href={() => "/contact"}
      picture={() => null}
      model={() => null}
      video={() => null}
      text={((key: string) => `[${key}]`) as ViewProps<BazaarSettings>["text"]}
    />,
  );
}

/** docs/features/sites/templates.md, "Bazaar" */
describe("Bazaar's home page", () => {
  it("has a door and a shelf for each category, in the store's order", () => {
    const html = render({ shelves: [shelf("bags", card(1)), shelf("lamps", card(2))], offers: null });
    expect(html).toContain('id="doors-title"');
    expect(html.indexOf('id="shelf-bags"')).toBeGreaterThan(0);
    expect(html.indexOf('id="shelf-bags"')).toBeLessThan(html.indexOf('id="shelf-lamps"'));
  });

  it("stands an offer that can be bought beside the opening, and shows no offers where there are none", () => {
    const offers = shelf("sale", card(7, { available: false, saving: "50% off" }), card(8, { saving: "25% off" }));
    const html = render({ shelves: [], offers });
    const stall = html.slice(html.indexOf('id="stall-title"'), html.indexOf('id="offers-title"'));
    expect(stall).toContain("Test item 8");
    expect(stall).not.toContain("Test item 7");
    expect(html).toContain("25% off");
    // What is out of stock is not told as a saving.
    expect(html).not.toContain("50% off");
    expect(render({ shelves: [], offers: null })).not.toContain('id="offers-title"');
    expect(render({ shelves: [], offers }, { offers: { show: false } })).not.toContain('id="offers-title"');
  });

  it("adds from a card with no script where there is nothing to choose, and leads to the product where there is", () => {
    const quick = card(1, { quickBuy: { action: "/cart/add", next: "/", variantId: "v1", choices: "/api/product?key=1" } });
    const chosen = render({ featured: [card(3, { quickBuy: { action: "/cart/add", next: "/", variantId: null, choices: "/api/product?key=3" } })], shelves: [], offers: null });
    expect(chosen).toContain('href="/products/test-3" rel="nofollow" data-pick="/api/product?key=3"');
    expect(chosen).not.toContain('action="/cart/add"');
    expect(render({ featured: [quick], shelves: [], offers: null })).toContain('value="v1"');
    expect(render({ featured: [card(2)], shelves: [], offers: null })).not.toContain('action="/cart/add"');
  });

  it("lays its shelves out as one long row, then two side by side", () => {
    const shelves = [1, 2, 3, 4, 5].map((n) => shelf(`s${String(n)}`));
    expect(blocksOf(shelves).map((block) => block.length)).toEqual([1, 2, 1, 1]);
    expect(blocksOf(shelves).flat()).toEqual(shelves);
    expect(blocksOf([])).toEqual([]);
  });
});
