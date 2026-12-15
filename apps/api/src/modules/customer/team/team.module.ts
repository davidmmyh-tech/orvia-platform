import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { TeamModule } from "@/modules/core/team/team.module";
import { PlanController } from "./features/plan/plan.controller";
import { PostsController } from "./features/posts/posts.controller";
import { RolesController } from "./features/roles/roles.controller";
import { TasksController } from "./features/tasks/tasks.controller";
import { TeamController } from "./features/team/team.controller";

/** Dashboard routes for a workspace's team: its roles, hiring and letting go, a campaign's plan, and working with one role alone. */
@Module({
  imports: [TeamModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [TeamController, PlanController, RolesController, TasksController, PostsController],
})
export class CustomerTeamModule {}
