import { Module } from "@nestjs/common";
import { PackagesModule } from "@/modules/core/packages/packages.module";
import { ListPackagesController } from "./features/list-packages/list-packages.controller";

/** The packages on sale, read by the landing (docs/features/billing/packages-and-prices.md). No sign-in. */
@Module({
  imports: [PackagesModule],
  controllers: [ListPackagesController],
})
export class PublicPackagesModule {}
