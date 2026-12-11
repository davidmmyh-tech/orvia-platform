import { Module } from "@nestjs/common";
import { CustomerAuthModule } from "../../customer/auth/auth.module";
import { ListPendingSignupsController } from "./features/list-pending-signups/list-pending-signups.controller";
import { VerifyPendingSignupController } from "./features/verify-pending-signup/verify-pending-signup.controller";

/** Staff views of customers. Part A: pending sign-ups, verified by hand (sign-up-and-sign-in.md). */
@Module({
  imports: [CustomerAuthModule],
  controllers: [ListPendingSignupsController, VerifyPendingSignupController],
})
export class UsersModule {}
