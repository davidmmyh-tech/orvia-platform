import { BullModule } from "@nestjs/bullmq";
import { TeamProposals } from "./domain/team-proposals";
import { TeamReaders } from "./domain/team-readers";
import { TeamFeedback } from "./domain/team-feedback";
import { Module } from "@nestjs/common";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { SocialModule } from "@/modules/core/social/social.module";
import { LandingPages } from "./domain/landing-pages";
import { Plans } from "./domain/plans";
import { Posts } from "./domain/posts";
import { ProductWork } from "./domain/product-work";
import { RoleChats } from "./domain/role-chats";
import { TaskRunner } from "./domain/task-runner";
import { RUN_TASKS_QUEUE, Tasks } from "./domain/tasks";
import { Team } from "./domain/team";

/** Public surface for other modules (they import only this file). */
export { roleIdOf, Team } from "./domain/team";
export { can, CHAT_LEAD, isRoleId, type Role, ROLE_ABILITIES, ROLE_IDS, ROLE_TEAMS, type RoleAbility, type RoleId, type RoleOutput, ROLES, rolesWith, type RoleTeam } from "./domain/roles";
export { WORK_KINDS, type WorkKind, workKindOf } from "./domain/role-work-rules";
export { RoleTasksDto, TeamDto, SetAutoApproveDto, TeamRoleDto } from "./domain/team.dto";
export { RoleChats } from "./domain/role-chats";
export { AskRoleDto, RoleChatDto, RoleChatExchangeDto, RoleChatFailedEventDto, RoleChatMessageDto } from "./domain/role-chat.dto";
export { ApproveTaskDto, AskChangesDto, AskProductDto, PreviewAgainDto, ProductMakeOptionsDto, ProductOptionsDto, TaskPictureDto, RoleOutputsDto, TaskDraftDto, TaskListDto, TaskListQueryDto, TaskWorkDto } from "./domain/task-work.dto";
export { ProductWork } from "./domain/product-work";
export { PRODUCT_MAKES, type ProductMake } from "./domain/product-rules";
export { TALK_ACTION } from "./domain/role-chat-rules";
export { Posts } from "./domain/posts";
export { ListPostsDto, PostDto, PostsDto, SavePostDto } from "./domain/post.dto";
export { type LandingPageAsk, type LandingPageMade, type LandingPageMaker, LandingPages } from "./domain/landing-pages";
export { Plans } from "./domain/plans";
export { PLAN_ACTION } from "./domain/plan-rules";
export { EditPlanTaskDto, DraftPlanDto, PlanDto, PlanTaskDto } from "./domain/plan.dto";
export { RUN_TASKS_QUEUE, type TaskChange, Tasks } from "./domain/tasks";
export { TaskRunner } from "./domain/task-runner";
export { DESIGN_ACTION, TASK_ACTION, TASK_ERRORS, TASK_STUCK_MINUTES, type TaskError, taskSystemTurn } from "./domain/task-rules";
export { pictureForPost, splitPictures } from "./domain/design-rules";
export { TASK_STATUSES, type TaskStatusName } from "./domain/plan.dto";
export { teamRules } from "./retention";

/**
 * The marketing team's roles (docs/features/team-roles.md).
 * A campaign's plan is here too (docs/features/plan-and-tasks.md): the Team lead's task list, its approval,
 * and the tasks it becomes, and so is working with one role alone (its conversation, its work, and what the Product designer is asked directly). The API only queues them; the worker runs them (team.jobs.module.ts).
 */
@Module({
  imports: [BullModule.registerQueue({ name: RUN_TASKS_QUEUE }), FlagsModule, AiModule, BriefModule, FilesModule, SocialModule, EntitlementsModule],
  providers: [LandingPages, Team, Plans, Posts, Tasks, TaskRunner, RoleChats, ProductWork, TeamFeedback, TeamReaders, TeamProposals],
  exports: [LandingPages, Team, Plans, Posts, Tasks, TaskRunner, RoleChats, ProductWork],
})
export class TeamModule {}
