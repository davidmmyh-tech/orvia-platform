import { Module } from "@nestjs/common";
import { DesignsModule } from "@/modules/core/designs/designs.module";
import { SitesModule } from "@/modules/core/sites/sites.module";
import { StaffDesignRequestsController } from "./features/design-requests/design-requests.controller";

/** Custom design requests and private template grants, for staff (docs/features/sites/custom-designs.md). */
@Module({
  imports: [DesignsModule, SitesModule],
  controllers: [StaffDesignRequestsController],
})
export class AdminDesignsModule {}
