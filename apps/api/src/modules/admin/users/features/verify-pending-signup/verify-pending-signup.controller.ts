/**
 * Staff admins verify a sign-up by hand, after confirming another way that the person owns the address
 * (sign-up-and-sign-in.md).
 */
import { Controller, HttpStatus, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { VerifiedSignupDto } from "../../domain/pending-signup.dto";
import { PendingSignups } from "../../domain/pending-signups";

@ApiTags("users", "admin")
@ApiCookieAuth("orvistra_staff_session")
@Controller("pending-signups")
export class VerifyPendingSignupController {
  constructor(private readonly signups: PendingSignups) {}

  @Post(":pendingSignupId/verify")
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "pendingSignups_verify",
    summary: "Verify a sign-up by hand",
    description:
      "Staff admins, after confirming another way that the person owns the address. Creates the user, account and workspace as if the link were opened, without signing anyone in; the free AI credits are given at their first sign-in. Recorded as `user.email_verified_by_staff`.",
  })
  @ApiDataResponse(VerifiedSignupDto, { status: HttpStatus.CREATED, description: "The user now exists and can sign in with the password they chose." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: already verified, expired or removed." })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  verify(@Param("pendingSignupId", new ParseUUIDPipe()) pendingSignupId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<VerifiedSignupDto> {
    return this.signups.verify(pendingSignupId, actor.id);
  }
}
