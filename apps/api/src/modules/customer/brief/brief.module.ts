import { Module } from "@nestjs/common";
import { AccountsModule } from "@/modules/core/accounts/accounts.module";
import { AiModule } from "@/modules/core/ai/ai.module";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { EntitlementsModule } from "@/modules/core/entitlements/entitlements.module";
import { BriefController } from "./features/brief/brief.controller";
import { BriefDraftController } from "./features/brief-draft/brief-draft.controller";
import { BusinessDetailsController } from "./features/business-details/business-details.controller";
import { BriefDraftService } from "./features/brief-draft/brief-draft.service";

export { BRIEF_DRAFT_ACTION } from "./features/brief-draft/brief-draft.service";

/** Dashboard routes for the workspace brief and its shortcut. */
@Module({
  imports: [BriefModule, AiModule, AccountsModule, CustomerAuthModule, EntitlementsModule],
  // The static path (`brief/draft`) before the section routes.
  controllers: [BriefDraftController, BriefController, BusinessDetailsController],
  providers: [BriefDraftService],
})
export class CustomerBriefModule {}
