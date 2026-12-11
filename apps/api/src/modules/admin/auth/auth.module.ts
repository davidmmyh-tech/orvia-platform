import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { PasswordHasher } from "../../../common/security/password";
import { SessionStore } from "./domain/session.store";
import { StaffAuthGuard } from "./domain/staff-auth.guard";
import { FirstSetupController } from "./features/first-setup/first-setup.controller";
import { FirstSetupService } from "./features/first-setup/first-setup.service";
import { StaffLoginController } from "./features/staff-login/staff-login.controller";
import { StaffLoginService } from "./features/staff-login/staff-login.service";
import { StaffLogoutController } from "./features/staff-logout/staff-logout.controller";
import { StaffMeController } from "./features/staff-me/staff-me.controller";

/** Public surface for other modules (they import only this file). */
export type { AuthenticatedStaff } from "./domain/authenticated-staff";
export { CurrentStaff, StaffOnly } from "./domain/decorators";
export { generatePassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, PasswordHasher } from "../../../common/security/password";
export { SESSION_IDLE_MS, SESSION_MAX_MS, SessionStore } from "./domain/session.store";
export { normalizeUsername, USERNAME_PATTERN } from "./domain/username";

/** Staff sign-in, sessions and first-time setup (docs/features/staff-login.md, first-time-setup.md). Registers the global default-deny guard. */
@Module({
  controllers: [StaffLoginController, StaffLogoutController, StaffMeController, FirstSetupController],
  providers: [PasswordHasher, SessionStore, StaffLoginService, FirstSetupService, { provide: APP_GUARD, useClass: StaffAuthGuard }],
  exports: [PasswordHasher, SessionStore],
})
export class AuthModule {}
