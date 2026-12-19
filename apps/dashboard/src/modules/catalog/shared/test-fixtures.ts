import type { Catalog, Category, Product, ProductSummary, ProductVariant, Spec } from "./catalog.service";

/** Test data for the catalog's page tests: obvious placeholders, never real products or prices. */

export const text = (en: string, ar = "") => ({ en, ar });

export const catalog: Catalog = { currency: "EGP", minorUnits: 2, suggestedCurrency: "EGP", currencyOpen: false, lowStock: 3, textInAll: false, languages: ["en", "ar"], canManage: true, products: 2 };

export const variant: ProductVariant = { id: "v1", values: [], sku: "TEST-1", price: 12050, salePrice: null, cost: 4000, keeps: 8050, stock: 7, low: false, pictureFileId: null };

export const product: Product = {
  id: "p1",
  type: "physical",
  slug: "test-product-1",
  title: text("Test product 1", "منتج تجريبي 1"),
  description: text("A test description."),
  featured: false,
  state: "ready",
  missing: [],
  archived: false,
  options: [],
  variants: [variant],
  pictures: [],
  categoryIds: [],
  specs: [],
  buyerFields: [],
  sections: [],
  createdAt: "2027-01-19T10:00:00.000Z",
  updatedAt: "2027-01-19T10:00:00.000Z",
};

export const summary: ProductSummary = { id: "p1", title: product.title, state: "ready", missing: [], archived: false, featured: false, coverFileId: null, priceFrom: 12050, priceTo: 12050, variants: 1, stock: 7, low: false, updatedAt: product.updatedAt };

export const category: Category = { id: "c1", slug: "test-category-1", name: text("Test category 1", "فئة تجريبية 1"), products: 1 };

export const spec: Spec = { id: "s1", name: text("Material", "الخامة"), type: "text", choices: [], filterable: false };
