import { Module } from "@nestjs/common";
import { TeamModule } from "@/modules/core/team/team.module";
import { TeamNumbersController } from "./features/team-numbers/team-numbers.controller";

/** Staff's view of hiring (docs/features/team-roles.md): numbers only. The kill switch is the `agents` flag. */
@Module({
  imports: [TeamModule],
  controllers: [TeamNumbersController],
})
export class AdminTeamModule {}
