import { describe, expect, it } from "vitest";
import { formAddress, softTarget, PROGRESS_AFTER_MS, progressAt } from "./soft-navigation-rules";

const here = new URL("https://shop.stores.test/products?sort=newest");
const at = (path: string) => new URL(path, here);

describe("a store's own pages open in place (storefront-catalog.md)", () => {
  it("opens another page of the store from the top, and the same page told something else where the reader is", () => {
    expect(softTarget(at("/about"), here)).toEqual({ to: "/about", keepScroll: false });
    expect(softTarget(at("/products?sort=price_asc"), here)).toEqual({ to: "/products?sort=price_asc", keepScroll: true });
  });

  it("leaves to the browser another site, a picture, a call, what search engines read, and a move inside the page", () => {
    expect(softTarget(new URL("https://elsewhere.test/products"), here)).toBeNull();
    for (const path of ["/media/x/1/640.webp", "/api/cart", "/essential/api/cart", "/sitemap.xml", "/robots.txt", "/products?sort=newest#list"]) expect(softTarget(at(path), here), path).toBeNull();
  });

  it("makes a form's address as the browser would, the pressed button's field included", () => {
    const address = formAddress(at("/products"), [
      ["priceMin", "10"],
      ["priceMax", ""],
      ["sort", "newest"],
    ]);
    expect(address.pathname + address.search).toBe("/products?priceMin=10&priceMax=&sort=newest");
  });
});

describe("the bar while a page is on its way", () => {
  it("starts with a little once it shows, runs on slower and slower, and never ends by itself", () => {
    expect(progressAt(PROGRESS_AFTER_MS)).toBeCloseTo(0.12);
    const steps = [500, 1000, 2000, 4000, 8000, 60_000].map(progressAt);
    for (let index = 1; index < steps.length; index += 1) {
      expect(steps[index]!).toBeGreaterThan(steps[index - 1]!);
      if (index > 1) expect(steps[index]! - steps[index - 1]!).toBeLessThan(steps[index - 1]! - steps[index - 2]! + 0.2);
    }
    expect(progressAt(600_000)).toBeLessThanOrEqual(0.92);
  });
});
