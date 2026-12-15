import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { Plans } from "./domain/plans";
import { Posts } from "./domain/posts";
import { RoleChats } from "./domain/role-chats";
import { TaskRunner } from "./domain/task-runner";
import { RUN_TASKS_QUEUE, Tasks } from "./domain/tasks";
import { Team } from "./domain/team";

/** Public surface for other modules (they import only this file). */
export { roleIdOf, Team } from "./domain/team";
export { isRoleId, type Role, ROLE_IDS, type RoleId, type RoleOutput, ROLES } from "./domain/roles";
export { RoleTasksDto, TeamDto, TeamRoleCountDto, TeamRoleDto } from "./domain/team.dto";
export { TeamEvent } from "./domain/team.events";
export { RoleChats } from "./domain/role-chats";
export { AskRoleDto, RoleChatDto, RoleChatExchangeDto, RoleChatMessageDto } from "./domain/role-chat.dto";
export { ApproveTaskDto, AskChangesDto, TaskPictureDto, RoleOutputsDto, TaskDraftDto, TaskWorkDto } from "./domain/task-work.dto";
export { TALK_ACTION } from "./domain/role-chat-rules";
export { Posts } from "./domain/posts";
export { ListPostsDto, PostDto, PostsDto, SavePostDto } from "./domain/post.dto";
export { PLAN_ACTION, Plans } from "./domain/plans";
export { EditPlanTaskDto, PlanDto, PlanTaskDto } from "./domain/plan.dto";
export { RUN_TASKS_QUEUE, type TaskChange, Tasks } from "./domain/tasks";
export { TaskRunner } from "./domain/task-runner";
export { DESIGN_ACTION, TASK_ACTION, TASK_ERRORS, TASK_STUCK_MINUTES, type TaskError } from "./domain/task-rules";
export { TASK_STATUSES, type TaskStatusName } from "./domain/plan.dto";
export { teamRules } from "./retention";

/**
 * The marketing team's roles and which of them a workspace hired (docs/features/team-roles.md).
 * A campaign's plan is here too (docs/features/plan-and-tasks.md): the Strategist's task list, its approval,
 * and the tasks it becomes, and so is working with one role alone (its conversation, its work). The API only queues them; the worker runs them (team.jobs.module.ts).
 */
@Module({
  imports: [BullModule.registerQueue({ name: RUN_TASKS_QUEUE }), FlagsModule, AiModule, BriefModule],
  providers: [Team, Plans, Posts, Tasks, TaskRunner, RoleChats],
  exports: [Team, Plans, Posts, Tasks, TaskRunner, RoleChats],
})
export class TeamModule {}
