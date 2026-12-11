import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";
import { PublishedContentModule } from "./published-content/published-content.module";

/** Routes anyone can call, with no session: health and the published landing content. */
@Module({
  imports: [HealthModule, PublishedContentModule],
})
export class PublicModule {}
