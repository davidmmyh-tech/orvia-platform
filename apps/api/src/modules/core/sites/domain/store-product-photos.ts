import { Injectable } from "@nestjs/common";

/** The photos of the product a store's home page is about: its first, as its pages show it. Null: no product is shown yet. */
export type ProductPhotosReader = (storeId: string) => Promise<{ productId: string; fileIds: string[] } | null>;

/**
 * The product's own photos, for what the fill action has made from them (docs/features/sites/fill.md,
 * "The film"). The catalog is core/commerce's, which builds on this module, so it registers the
 * reader here at start; with none, no product is known.
 */
@Injectable()
export class StoreProductPhotos {
  private reader: ProductPhotosReader | null = null;

  register(reader: ProductPhotosReader): void {
    this.reader = reader;
  }

  async of(storeId: string): Promise<{ productId: string; fileIds: string[] } | null> {
    return this.reader ? this.reader(storeId) : null;
  }
}
