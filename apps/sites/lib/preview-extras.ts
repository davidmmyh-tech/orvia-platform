import "server-only";
import { NO_QUERY } from "./catalog-view";
import { readCatalog, readProducts, sampleOf } from "./page-data";
import { previewPlaces, type PreviewPlaces } from "./preview-places";
import { type Site, usesOf } from "./site";

/**
 * What a store's preview tells its editor besides the page (docs/features/sites/editor.md,
 * "Every page"): where each page it can show is, and whether it shows sample products because the
 * store has none yet.
 */
export async function previewExtras(storeId: string, site: Site): Promise<{ places: PreviewPlaces; sample: boolean }> {
  const [catalog, sample] = await Promise.all([readCatalog(storeId, "now"), sampleOf(storeId, "now")]);
  const first = await readProducts(storeId, "now", NO_QUERY, catalog.minorUnits, null);
  const product = first.kind === "found" ? (first.data.items[0] ?? null) : null;
  const category = catalog.categories.find((item) => item.products > 0)?.slug ?? null;
  return { places: previewPlaces(usesOf(site), { category, product: product && { slug: product.slug, key: product.key } }), sample: sample !== null };
}
