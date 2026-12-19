import type { Prisma } from "@/generated/prisma/client";
import type { ProductDto, ProductSummaryDto, ProductVariantDto } from "./catalog.dto";
import { keepsPerUnit, textOf } from "./catalog-rules";
import type { CatalogStore } from "./catalogs";
import { richTextOf } from "@orvistra/templates";
import { missingOf, stateOf } from "./product-rules";
import { type SpecNow, specValuesOf } from "./spec-rules";

/** A section's stored documents, whatever the column holds; each is read again where it is shown. */
export const documentsOf = (value: unknown): { en: unknown; ar: unknown } => {
  const from = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return { en: from.en ?? null, ar: from.ar ?? null };
};

/**
 * A product as the dashboard reads it (docs/features/commerce/catalog.md): what is selected, and
 * the row turned into the answer. Its state and what is missing are worked out here, each time.
 */
const live = { archivedAt: null } as const;

export const productSelect = {
  id: true,
  type: true,
  slug: true,
  title: true,
  description: true,
  featured: true,
  publishedAt: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  options: { orderBy: { position: "asc" }, select: { id: true, name: true, values: { orderBy: { position: "asc" }, select: { id: true, label: true } } } },
  variants: {
    where: live,
    orderBy: { position: "asc" },
    select: { id: true, sku: true, price: true, salePrice: true, cost: true, stock: true, pictureFileId: true, values: { select: { optionId: true, valueId: true } } },
  },
  pictures: { orderBy: { position: "asc" }, select: { fileId: true, alt: true } },
  categories: { select: { categoryId: true } },
  specs: true,
  buyerFields: { orderBy: { position: "asc" }, select: { id: true, label: true, required: true, maxLength: true } },
  sections: { orderBy: { position: "asc" }, select: { id: true, title: true, content: true } },
} satisfies Prisma.ProductSelect;
export type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

export const summarySelect = {
  id: true,
  title: true,
  featured: true,
  publishedAt: true,
  archivedAt: true,
  updatedAt: true,
  createdAt: true,
  variants: { where: live, select: { price: true, salePrice: true, stock: true } },
  pictures: { orderBy: { position: "asc" }, select: { fileId: true } },
} satisfies Prisma.ProductSelect;
export type SummaryRow = Prisma.ProductGetPayload<{ select: typeof summarySelect }>;

const isLow = (stock: number | null, store: Pick<CatalogStore, "lowStock">): boolean => stock !== null && store.lowStock !== null && stock <= store.lowStock;

/** `pictures`: the files that are still ready pictures of the workspace. One that is gone is left out, as if it was never there. */
export function toProduct(row: ProductRow, store: CatalogStore, pictures: ReadonlySet<string>, specs: readonly SpecNow[]): ProductDto {
  const title = textOf(row.title);
  const missing = missingOf({ title, variants: row.variants }, store);
  // A variant's values in the order of the product's options, whatever order the rows came in.
  const order = new Map(row.options.map((option, at) => [option.id, at]));
  const variants: ProductVariantDto[] = row.variants.map((variant) => ({
    id: variant.id,
    values: [...variant.values].sort((a, b) => (order.get(a.optionId) ?? 0) - (order.get(b.optionId) ?? 0)),
    sku: variant.sku,
    price: variant.price,
    salePrice: variant.salePrice,
    cost: variant.cost,
    keeps: keepsPerUnit(variant),
    stock: variant.stock,
    low: isLow(variant.stock, store),
    pictureFileId: variant.pictureFileId && pictures.has(variant.pictureFileId) ? variant.pictureFileId : null,
  }));
  return {
    id: row.id,
    type: "physical",
    slug: row.slug,
    title,
    description: textOf(row.description),
    featured: row.featured,
    state: stateOf(row.publishedAt !== null, missing),
    missing,
    archived: row.archivedAt !== null,
    options: row.options.map((option) => ({ id: option.id, name: textOf(option.name), values: option.values.map((value) => ({ id: value.id, label: textOf(value.label) })) })),
    variants,
    pictures: row.pictures.filter((picture) => pictures.has(picture.fileId)).map((picture) => ({ fileId: picture.fileId, alt: textOf(picture.alt) })),
    categoryIds: row.categories.map((category) => category.categoryId),
    specs: specValuesOf(specs, row.specs),
    buyerFields: row.buyerFields.map((field) => ({ id: field.id, label: textOf(field.label), required: field.required, maxLength: field.maxLength })),
    // A stored document is read again each time: one nobody can read is shown as not written, never as an error.
    sections: row.sections.map((section) => ({ id: section.id, title: textOf(section.title), content: { en: richTextOf(documentsOf(section.content).en) as Record<string, unknown> | null, ar: richTextOf(documentsOf(section.content).ar) as Record<string, unknown> | null } })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toSummary(row: SummaryRow, store: CatalogStore, pictures: ReadonlySet<string>): ProductSummaryDto {
  const title = textOf(row.title);
  const missing = missingOf({ title, variants: row.variants }, store);
  const sells = row.variants.flatMap((variant) => (variant.price === null ? [] : [variant.salePrice ?? variant.price]));
  const counted = row.variants.every((variant) => variant.stock !== null);
  return {
    id: row.id,
    title,
    state: stateOf(row.publishedAt !== null, missing),
    missing,
    archived: row.archivedAt !== null,
    featured: row.featured,
    coverFileId: row.pictures.find((picture) => pictures.has(picture.fileId))?.fileId ?? null,
    priceFrom: sells.length > 0 ? Math.min(...sells) : null,
    priceTo: sells.length > 0 ? Math.max(...sells) : null,
    variants: row.variants.length,
    stock: counted ? row.variants.reduce((total, variant) => total + (variant.stock ?? 0), 0) : null,
    low: row.variants.some((variant) => isLow(variant.stock, store)),
    updatedAt: row.updatedAt.toISOString(),
  };
}
