import { Module } from "@nestjs/common";
import { CustomerAuthModule } from "@/modules/core/auth/auth.module";
import { FlagsModule } from "@/modules/core/flags/flags.module";
import { NotificationsModule } from "@/modules/core/notifications/notifications.module";
import { RecoveryModule } from "@/modules/core/recovery/recovery.module";
import { CancelRecoveryController } from "./features/cancel-recovery/cancel-recovery.controller";
import { RequestRecoveryController } from "./features/request-recovery/request-recovery.controller";

/** Public-facing routes to ask for an account back, and to cancel the request. */
@Module({
  imports: [RecoveryModule, CustomerAuthModule, FlagsModule, NotificationsModule],
  controllers: [RequestRecoveryController, CancelRecoveryController],
})
export class CustomerRecoveryModule {}
