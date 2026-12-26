import { defaultSettings, templates } from "@orvistra/templates";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { cartPageView } from "./cart-page-view";
import { demoCart } from "./demo/demo-reads";
import type { Site } from "./site";

const site = (language: "en" | "ar" = "en"): Site => ({ template: "horizon", settings: defaultSettings(templates.horizon), facts: templates.horizon.demo.facts, pictures: {}, models: [], videos: {}, language, updatedAt: null, pages: [] });

/** docs/features/commerce/checkout.md, "The cart page" */
describe("the cart as a template is handed it", () => {
  it("hands every line, word and amount ready, with the store's addresses", () => {
    const cart = demoCart("horizon");
    const view = cartPageView({ site: site(), base: "/horizon", cart, problem: undefined, actions: false });
    expect(view).toMatchObject({ state: "filled", actions: false, here: "/horizon/cart", count: cart.count, problem: null, checkoutHref: "/horizon/checkout", blocked: null });
    expect(view.lines).toHaveLength(cart.lines.length);
    expect(view.lines[0]!.href).toMatch(/^\/horizon\/products\//);
    expect(view.lines[0]!.total).toMatch(/\d/);
    expect(view.subtotal).toMatch(/\d/);
    expect(view.words.title).toBe("Your cart");
    expect(view.lines[0]!.removeLabel).toBe(`Remove ${view.lines[0]!.title}`);
  });

  it("says in the page's language what went wrong, and what is empty or unread", () => {
    expect(cartPageView({ site: site(), base: "", cart: demoCart("horizon"), problem: "not_enough_stock", actions: false }).problem).toBe("There are not that many left.");
    expect(cartPageView({ site: site("ar"), base: "", cart: "failed", problem: undefined, actions: false })).toMatchObject({ state: "failed", lines: [], checkoutHref: null });
    expect(cartPageView({ site: site(), base: "", cart: { ...demoCart("horizon"), lines: [], count: 0 }, problem: undefined, actions: false }).state).toBe("empty");
  });

  it("leads to no checkout where nothing can be ordered, and says why", () => {
    const view = cartPageView({ site: site(), base: "", cart: { ...demoCart("horizon"), blocked: "no_way" }, problem: undefined, actions: false });
    expect(view).toMatchObject({ checkoutHref: null, blocked: "This store is not taking orders yet.", shippingNote: null });
  });
});
