import { Module } from "@nestjs/common";
import { ContentModule } from "@/modules/core/content/content.module";
import { PublishedContentController } from "./features/published-content/published-content.controller";

/** The published landing content, read by the landing (docs/features/landing-cms.md). No sign-in. */
@Module({
  imports: [ContentModule],
  controllers: [PublishedContentController],
})
export class PublishedContentModule {}
