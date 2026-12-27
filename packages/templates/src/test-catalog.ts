import type { CatalogView } from "./view.ts";

/** A store's catalog as the templates' tests are handed it. */
export const LOGO = "00000000-0000-4000-8000-0000000000f1";
export const PHOTO = "00000000-0000-4000-8000-0000000000f2";

export const card = { href: "/products/test-bag-0a1b2c3d", title: "Test bag", picture: null, alt: "", price: "$49.50", compareAt: "$60", saving: "17% off", from: true, available: false, quickBuy: null };
export const shop: CatalogView = { open: true, productsHref: "/products", cartHref: null, accountHref: null, searchHref: "/search", featured: [card], categories: [], list: null, product: null };
export const list: NonNullable<CatalogView["list"]> = {
  kind: "category",
  title: "Bags",
  query: "",
  notice: null,
  summary: "1 product",
  items: [card],
  categories: [
    { label: "All", href: "/products", current: false },
    { label: "Bags", href: "/categories/bags", current: true },
  ],
  sorts: [{ label: "Newest", href: "/categories/bags?sort=newest", current: false }],
  filters: [{ name: "Material", choices: [{ label: "Canvas", href: "/categories/bags?spec=a%3Ab", current: true }] }],
  price: { action: "/categories/bags", min: "10", max: "", hidden: [{ name: "sort", value: "newest" }] },
  clear: "/categories/bags",
  pages: { summary: "Page 1 of 2", previous: null, next: "/categories/bags?page=2" },
  searchAction: "/search",
};
export const product: NonNullable<CatalogView["product"]> = {
  title: "Test bag",
  description: "A bag for tests.",
  trail: [{ label: "Products", href: "/products" }],
  pictures: [{ picture: { src: "/media/" + PHOTO, width: 800, height: 800 }, alt: "The bag" }],
  options: [
    {
      name: "Size",
      values: [
        { label: "S", href: "/products/test-bag-0a1b2c3d?variant=v1", variantId: "v1", chosen: true, available: true },
        { label: "L", href: null, variantId: null, chosen: false, available: false },
      ],
    },
  ],
  price: "$49.50",
  compareAt: null,
  saving: null,
  available: true,
  variantId: "v1",
  buy: null,
  specs: [{ name: "Material", value: "Canvas" }],
  sections: [
    {
      title: "Care",
      content: {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Washing" }] },
          { type: "paragraph", content: [{ type: "text", text: "See our ", marks: [{ type: "bold" }] }, { type: "text", text: "returns", marks: [{ type: "link", attrs: { href: "/returns" } }] }] },
          { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Cold water" }] }] }] },
          { type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Size" }] }] }] }] },
          { type: "image", attrs: { fileId: PHOTO, alt: "A label" } },
          { type: "image", attrs: { fileId: LOGO, alt: "Gone" } },
        ],
      },
    },
  ],
  others: [card],
  share: { whatsapp: "https://wa.me/?text=x", url: "https://test-store.example/products/test-bag-0a1b2c3d" },
};
