import { Module } from "@nestjs/common";
import { TaskListController } from "./features/tasks/task-list.controller";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { SocialModule } from "@/modules/core/social/social.module";
import { TeamModule } from "@/modules/core/team/team.module";
import { PlanController } from "./features/plan/plan.controller";
import { PostsController } from "./features/posts/posts.controller";
import { ProductController } from "./features/product/product.controller";
import { RolesController } from "./features/roles/roles.controller";
import { TasksController } from "./features/tasks/tasks.controller";
import { TeamController } from "./features/team/team.controller";
import { VideoController } from "./features/video/video.controller";
import { PutOnController } from "./features/put-on/put-on.controller";
import { SkillsController } from "./features/skills/skills.controller";

/** Dashboard routes for a workspace's team: its roles, hiring and letting go, a campaign's plan, working with one role alone, the workspace's own skills, and asking the Product designer and the Videographer for work. */
@Module({
  imports: [TeamModule, SocialModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [TeamController, PlanController, RolesController, ProductController, VideoController, PutOnController, SkillsController, TaskListController, TasksController, PostsController],
})
export class CustomerTeamModule {}
