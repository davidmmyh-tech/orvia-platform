import { describe, expect, it } from "vitest";
import { menuRows } from "./menu.schema";

const pages = [
  { slug: "sale", title: { en: "Sale", ar: "تخفيضات" }, inMenu: true, state: "public" as const },
  { slug: "soon", title: { en: "Coming soon", ar: "" }, inMenu: true, state: "draft" as const },
  {
    slug: "out",
    title: { en: "Not in the menu", ar: "" },
    inMenu: false,
    state: "public" as const,
  },
];

describe("the menu's rows in the editor", () => {
  it("lists the store's own entries and the pages in its menu, in the store's order", () => {
    expect(menuRows([], pages, "en", "en").map((row) => row.key)).toEqual([
      "home",
      "products",
      "about",
      "contact",
      "page:sale",
      "page:soon",
    ]);
    expect(menuRows(["page:soon", "contact"], pages, "en", "en").map((row) => row.key)).toEqual([
      "page:soon",
      "contact",
      "home",
      "products",
      "about",
      "page:sale",
    ]);
  });

  it("names a page in the language being edited, falling back to the default one, and says which are not public yet", () => {
    const rows = menuRows([], pages, "ar", "en");
    expect(rows.find((row) => row.key === "page:sale")).toEqual({
      key: "page:sale",
      title: "تخفيضات",
      isPublic: true,
    });
    expect(rows.find((row) => row.key === "page:soon")).toEqual({
      key: "page:soon",
      title: "Coming soon",
      isPublic: false,
    });
  });
});
