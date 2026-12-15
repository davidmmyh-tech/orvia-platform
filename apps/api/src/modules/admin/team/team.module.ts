import { Module } from "@nestjs/common";
import { TeamModule } from "@/modules/core/team/team.module";
import { TeamTasks } from "./domain/team-tasks";
import { TeamTasksController } from "./features/tasks/team-tasks.controller";
import { TeamNumbersController } from "./features/team-numbers/team-numbers.controller";

/** Staff's view of hiring (docs/features/team-roles.md) and of the tasks (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. The kill switch is the `agents` flag. */
@Module({
  imports: [TeamModule],
  controllers: [TeamNumbersController, TeamTasksController],
  providers: [TeamTasks],
})
export class AdminTeamModule {}
