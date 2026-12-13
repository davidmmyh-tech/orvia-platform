import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { Entitlements } from "../../../entitlements/entitlements.module";
import type { AuthenticatedUser } from "../../domain/authenticated-user";
import { CurrentUser } from "../../domain/decorators";
import { loadMe, MeDto } from "../../domain/me.dto";

@ApiTags("auth")
@ApiCookieAuth("orvia_customer_session")
@Controller("auth")
export class MeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly entitlements: Entitlements,
  ) {}

  @Get("me")
  @ApiOperation({ operationId: "auth_me", summary: "The signed-in user", description: "The user, their accounts with their role, plan and usage (limits, add-ons, AI credits left), and the workspaces they can open." })
  @ApiDataResponse(MeDto)
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`: not signed in, or the session ended." })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeDto> {
    return loadMe(this.prisma, user.id, this.clock.now(), (accountId) => this.entitlements.usage(accountId));
  }
}
