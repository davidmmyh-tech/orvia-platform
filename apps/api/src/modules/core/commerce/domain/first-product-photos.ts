import { Injectable, type OnModuleInit } from "@nestjs/common";
import { PrismaService } from "@/infra/database/prisma.service";
import { StoreProductPhotos } from "@/modules/core/sites/sites.module";

/**
 * Tells the fill action which product a store's home page is about, and its photos
 * (docs/features/sites/fill.md, "The film"): the first of the store's own list, in the order its
 * pages show (featured, then newest), as a store that sells one product shows it
 * (storefront-catalog.md). Archived and unpublished products are not on the page, so not here.
 */
@Injectable()
export class FirstProductPhotos implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: StoreProductPhotos,
  ) {}

  onModuleInit(): void {
    this.photos.register(async (storeId) => {
      const product = await this.prisma.product.findFirst({
        where: { storeId, publishedAt: { not: null }, archivedAt: null },
        orderBy: [{ featured: "desc" }, { publishedAt: "desc" }, { id: "asc" }],
        select: { id: true, pictures: { orderBy: { position: "asc" }, select: { fileId: true } } },
      });
      return product ? { productId: product.id, fileIds: product.pictures.map((picture) => picture.fileId) } : null;
    });
  }
}
