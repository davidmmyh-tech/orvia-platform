import { Module } from "@nestjs/common";
import { BriefModule } from "@/modules/core/brief/brief.module";
import { BriefNumbersController } from "./features/brief-numbers/brief-numbers.controller";

/** Staff's view of workspace preparation (docs/features/workspace-brief.md): numbers only. The kill switch is the `workspace_brief` flag. */
@Module({
  imports: [BriefModule],
  controllers: [BriefNumbersController],
})
export class AdminBriefModule {}
