import { BullModule } from "@nestjs/bullmq";
import { TeamProposals } from "./domain/team-proposals";
import { TeamReaders } from "./domain/team-readers";
import { TaskApprovals } from "./domain/task-approvals";
import { TeamSuggestions } from "./domain/team-suggestions";
import { TeamWaiting } from "./domain/team-waiting";
import { TeamFeedback } from "./domain/team-feedback";
import { Module } from "@nestjs/common";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { FilesModule } from "@/modules/core/files/files.module";
import { SocialModule } from "@/modules/core/social/social.module";
import { ChatCampaigns } from "./domain/chat-campaigns";
import { LandingPages } from "./domain/landing-pages";
import { PlanMakers } from "./domain/plan-makers";
import { Plans } from "./domain/plans";
import { Posts } from "./domain/posts";
import { ProductWork } from "./domain/product-work";
import { TaskRunner } from "./domain/task-runner";
import { RUN_TASKS_QUEUE, Tasks } from "./domain/tasks";
import { Team } from "./domain/team";
import { StoreLooks } from "./domain/store-looks";
import { PutOn } from "./domain/put-on";
import { BrandModule } from "@/modules/core/brand/brand.module";
import { MadeVideos } from "./domain/made-videos";
import { VideoWork } from "./domain/video-work";
import { Skills } from "./domain/skills";

/** Public surface for other modules (they import only this file). */
export { roleIdOf, Team } from "./domain/team";
export { can, TEAM_CHAT, isRoleId, type Role, ROLE_ABILITIES, ROLE_IDS, ROLE_TEAMS, type RoleAbility, type RoleId, type RoleOutput, ROLES, rolesWith, type RoleTeam } from "./domain/roles";
export { WORK_KINDS, type WorkKind, workKindOf } from "./domain/role-work-rules";
export { RoleTasksDto, TeamDto, SetAutoApproveDto, TeamRoleDto } from "./domain/team.dto";
export { ApproveTaskDto, AskChangesDto, AskProductDto, PreviewAgainDto, ProductMakeOptionsDto, ProductOptionsDto, TaskPictureDto, RoleOutputsDto, TaskDraftDto, TaskListDto, TaskListQueryDto, TaskWorkDto } from "./domain/task-work.dto";
export { type MadeVideo, MadeVideos } from "./domain/made-videos";
export { ProductWork } from "./domain/product-work";
export { PRODUCT_MAKES, type ProductMake } from "./domain/product-rules";
export { type VideoAsk, VideoWork } from "./domain/video-work";
export { AskVideoDto, ChangeVideoSoundDto, VideoMusicOptionsDto, VideoOptionsDto, VideoProductOptionsDto, VideoShapeDto, VideoSoundOptionsDto, VideoVoiceChoiceDto, VideoVoiceOptionsDto } from "./domain/video-work.dto";
export { PageBriefDto, PictureBriefDto, PictureProductDto, SceneBriefDto, StoryboardDto, TaskBriefDto, VideoMusicDto, VideoSoundDto, VideoVoiceDto } from "./domain/task-brief.dto";
export { CLIP_RULES, VIDEO_ACTION, VIDEO_RULES, VIDEO_SHAPE_DEFAULT, VIDEO_SHAPE_IDS, VIDEO_SOUND_ACTION, VIDEO_STILL_ACTION, type VideoShape } from "./domain/video-rules";
export { MUSIC_RULES, type VideoSound } from "./domain/video-sound-rules";
export { TALK_ACTION } from "./domain/role-work-rules";
export { Posts } from "./domain/posts";
export { ListPostsDto, PostDto, PostsDto, SavePostDto } from "./domain/post.dto";
export { type LandingPageAsk, type LandingPageMade, type LandingPageMaker, LandingPages } from "./domain/landing-pages";
export { Plans } from "./domain/plans";
export { PLAN_ACTION } from "./domain/plan-rules";
export { EditPlanDirectionDto, EditPlanTaskDto, DraftPlanDto, PlanDto, PlanTaskDto } from "./domain/plan.dto";
export { RUN_TASKS_QUEUE, type TaskChange, Tasks } from "./domain/tasks";
export { TaskApprovals } from "./domain/task-approvals";
export { TaskApprovalDto, TaskApprovalQueryDto } from "./domain/task-approval.dto";
export { TaskRunner } from "./domain/task-runner";
export { DESIGN_ACTION, TASK_ACTION, TASK_ERRORS, TASK_MAKES, TASK_STUCK_MINUTES, type TaskError, type TaskMake, lookNote, NO_PRODUCT_RULE, PRODUCT_NOT_SHOWN, taskSystemTurn, withoutProduct } from "./domain/task-rules";
export { type StoreLookReader, StoreLooks } from "./domain/store-looks";
export { Skills } from "./domain/skills";
export { SaveSkillDto, SkillDto, SkillsDto } from "./domain/skill.dto";
export { SKILL_ROLES, SKILLS_MAX } from "./domain/skill-rules";
export { CAMPAIGN_STYLES, type CampaignStyle, styledMovement } from "./domain/campaign-styles";
export { PAGE_CRAFT, PAGE_KIND_IDS, PAGE_KIND_SHAPE, PAGE_KINDS_NOTE, type PageKind, pageKindNote, pageKindOf } from "./domain/page-kinds";
export { VIDEO_SHOTS, type VideoShot } from "./domain/video-shots";
export { type CatalogOnSource, type OnDiscountFacts, type OnProductFacts, type OnText, PutOn, type StoreOnSource } from "./domain/put-on";
export { END_CARD_SECONDS, ON_ITEMS, ON_PLACES, ON_TEXT_MAX, ON_WHYS, type LeftOff, type OnItem, type OnWhy } from "./domain/put-on-rules";
export { LeftOffDto, OnDiscountDto, OnPriceDto, OnProductDto, OnTextDto, PutOnOptionsDto } from "./domain/put-on.dto";
export { OnChoiceDto, PictureOnDto, VideoEndDto, VideoOnDto } from "./domain/task-brief.dto";
export { pictureForPost, splitPictures } from "./domain/design-rules";
export { TASK_STATUSES, type TaskStatusName } from "./domain/plan.dto";
export { teamRules } from "./retention";

/**
 * The marketing team's roles (docs/features/team-roles.md).
 * A campaign's plan is here too (docs/features/plan-and-tasks.md): the Team chat's task list, its approval,
 * and the tasks it becomes, and so is working with one role alone (its conversation, its work, and what the Product designer and the Videographer are asked directly). The API only queues them; the worker runs them (team.jobs.module.ts).
 */
@Module({
  imports: [BullModule.registerQueue({ name: RUN_TASKS_QUEUE }), FlagsModule, AiModule, BriefModule, FilesModule, SocialModule, EntitlementsModule, BrandModule],
  providers: [ChatCampaigns, MadeVideos, TeamSuggestions, LandingPages, PlanMakers, Team, Plans, Posts, Tasks, TaskRunner, ProductWork, VideoWork, TeamFeedback, TeamReaders, TeamProposals, TeamWaiting, TaskApprovals, StoreLooks, PutOn, Skills],
  exports: [MadeVideos, LandingPages, Team, Plans, Posts, Tasks, TaskApprovals, TaskRunner, ProductWork, VideoWork, StoreLooks, PutOn, Skills],
})
export class TeamModule {}
export { PRODUCT_PHOTOS_MAX } from "./domain/product-rules";
