import { Module } from "@nestjs/common";
import { AuthModule } from "@/modules/admin/auth/auth.module";
import { StaffAccounts } from "./domain/staff-accounts";
import { CreateStaffController } from "./features/create-staff/create-staff.controller";
import { CreateStaffService } from "./features/create-staff/create-staff.service";
import { ListStaffController } from "./features/list-staff/list-staff.controller";
import { ResetStaffPasswordController } from "./features/reset-staff-password/reset-staff-password.controller";
import { ResetStaffPasswordService } from "./features/reset-staff-password/reset-staff-password.service";
import { UpdateStaffController } from "./features/update-staff/update-staff.controller";

export { staffRules } from "./retention";

/** Public surface, used by the staff:create and staff:reset-password scripts. */
export { CreateStaffService } from "./features/create-staff/create-staff.service";
export { ResetStaffPasswordService } from "./features/reset-staff-password/reset-staff-password.service";

/** Staff accounts, managed by admins (docs/features/staff-login.md). */
@Module({
  imports: [AuthModule],
  controllers: [ListStaffController, CreateStaffController, ResetStaffPasswordController, UpdateStaffController],
  providers: [StaffAccounts, CreateStaffService, ResetStaffPasswordService],
  exports: [CreateStaffService, ResetStaffPasswordService],
})
export class StaffModule {}
