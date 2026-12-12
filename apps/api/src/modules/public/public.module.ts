import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";
import { PublicPackagesModule } from "./packages/packages.module";
import { PublishedContentModule } from "./published-content/published-content.module";

/** Routes anyone can call, with no session: health, the published landing content and the packages on sale. */
@Module({
  imports: [HealthModule, PublishedContentModule, PublicPackagesModule],
})
export class PublicModule {}
