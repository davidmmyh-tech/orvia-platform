/**
 * The signed-in person with their accounts, workspaces and each account's plan and usage: what the
 * dashboard loads first (sign-up-and-sign-in.md).
 */
import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser, MeDto } from "@/modules/core/auth/auth.module";
import { MeService } from "./me.service";

@ApiTags("auth")
@ApiCookieAuth("orvistra_customer_session")
@Controller("auth")
export class MeController {
  constructor(private readonly service: MeService) {}

  @Get("me")
  @ApiOperation({ operationId: "auth_me", summary: "The signed-in user", description: "The user, their accounts with their role, plan and usage (limits, add-ons, AI credits left), and the workspaces they can open." })
  @ApiDataResponse(MeDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: not signed in, or the session ended." })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeDto> {
    return this.service.me(user.id);
  }
}
