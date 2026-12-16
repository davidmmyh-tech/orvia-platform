import { Module } from "@nestjs/common";
import { TeamModule } from "@/modules/core/team/team.module";
import { TeamTasks } from "./domain/team-tasks";
import { TeamTasksController } from "./features/tasks/team-tasks.controller";

/** Staff's view of the team's tasks (docs/features/plan-and-tasks.md): numbers, and recovery of failed and stuck tasks. The kill switch is the `agents` flag. */
@Module({
  imports: [TeamModule],
  controllers: [TeamTasksController],
  providers: [TeamTasks],
})
export class AdminTeamModule {}
