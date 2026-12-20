import { Module } from "@nestjs/common";
import { HealthModule } from "./health/health.module";
import { PublicPackagesModule } from "./packages/packages.module";
import { PublishedContentModule } from "./published-content/published-content.module";
import { StorePaymentsModule } from "./store-payments/store-payments.module";

/** Routes anyone can call, with no session: health, the published landing content, the packages on sale, and stores' gateways' messages. */
@Module({
  imports: [HealthModule, PublishedContentModule, PublicPackagesModule, StorePaymentsModule],
})
export class PublicModule {}
