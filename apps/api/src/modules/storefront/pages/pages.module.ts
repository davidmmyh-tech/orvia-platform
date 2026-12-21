import { Module } from "@nestjs/common";
import { PagesModule } from "@/modules/core/pages/pages.module";
import { PublicPagesController } from "./features/public-pages/public-pages.controller";

/** A store's custom pages, for the stores app (docs/features/sites/custom-pages.md). */
@Module({ imports: [PagesModule], controllers: [PublicPagesController] })
export class StorefrontPagesModule {}
