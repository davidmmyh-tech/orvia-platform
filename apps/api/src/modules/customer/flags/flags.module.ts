import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { FlagStatesController } from "./features/flag-states/flag-states.controller";

/** What the customer apps read of the feature flags (docs/features/feature-flags-and-audit.md). */
@Module({
  imports: [FlagsModule],
  controllers: [FlagStatesController],
})
export class CustomerFlagsModule {}
