import { Module } from "@nestjs/common";
import { DesignsModule } from "@/modules/core/designs/designs.module";
import { DesignRequestsController } from "./features/design-requests/design-requests.controller";

/** A store's custom design requests (docs/features/sites/custom-designs.md). */
@Module({
  imports: [DesignsModule],
  controllers: [DesignRequestsController],
})
export class CustomerDesignsModule {}
