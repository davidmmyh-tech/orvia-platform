import { describe, expect, it } from "vitest";
import { customMenuKey, isMenuKey, orderMenu } from "./menu.ts";
import { readSiteContent } from "./site-content.ts";

const entries = ["home", "products", "about", "contact", "page:sale"].map((key) => ({ key }));
const keys = (list: Array<{ key: string }>) => list.map((entry) => entry.key);

describe("the store's menu", () => {
  it("keeps the menu's own order when the merchant chose none", () => {
    expect(keys(orderMenu(entries, []))).toEqual(["home", "products", "about", "contact", "page:sale"]);
  });

  it("puts what the order names first, as it names them, and what it does not name after, in its own order", () => {
    expect(keys(orderMenu(entries, ["page:sale", "contact"]))).toEqual(["page:sale", "contact", "home", "products", "about"]);
  });

  it("passes over what the order names that is not there: a page taken out of the menu, no products yet", () => {
    expect(keys(orderMenu(entries.filter((entry) => entry.key !== "products"), ["products", "page:gone", "about"]))).toEqual(["about", "home", "contact", "page:sale"]);
  });

  it("knows its own entries and a custom page by its address, and keeps no other", () => {
    expect(customMenuKey("winter-sale")).toBe("page:winter-sale");
    expect(["home", "products", "page:x"].every(isMenuKey)).toBe(true);
    expect(["search", "cart", "page:", "returns"].some(isMenuKey)).toBe(false);
    expect(readSiteContent({ menu: ["about", "home"] }).menu).toEqual(["about", "home"]);
    expect(readSiteContent({ menu: ["cart"] }).menu).toEqual(readSiteContent({}).menu);
  });
});
