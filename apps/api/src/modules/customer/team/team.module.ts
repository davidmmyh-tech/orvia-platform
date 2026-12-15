import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { TeamModule } from "@/modules/core/team/team.module";
import { PlanController } from "./features/plan/plan.controller";
import { TeamController } from "./features/team/team.controller";

/** Dashboard routes for a workspace's team: its roles, hiring and letting go, and a campaign's plan. */
@Module({
  imports: [TeamModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  controllers: [TeamController, PlanController],
})
export class CustomerTeamModule {}
