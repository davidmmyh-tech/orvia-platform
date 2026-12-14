import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { ListFlagsController } from "./features/list-flags/list-flags.controller";
import { SetFlagController } from "./features/set-flag/set-flag.controller";

/** Staff routes for feature flags. The flags themselves are in core. */
@Module({
  imports: [FlagsModule],
  controllers: [ListFlagsController, SetFlagController],
})
export class AdminFlagsModule {}
