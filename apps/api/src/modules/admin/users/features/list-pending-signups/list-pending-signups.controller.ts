import { Controller, Get, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse } from "../../../../../common/responses/api-data-response";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { normalizeEmail } from "../../../../customer/auth/auth.module";
import { StaffOnly } from "../../../auth/auth.module";
import { PendingSignupDto, PendingSignupQueryDto, toPendingSignup } from "../../domain/pending-signup.dto";

@ApiTags("users", "admin")
@ApiCookieAuth("orvia_staff_session")
@Controller("pending-signups")
export class ListPendingSignupsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  @Get()
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "pendingSignups_list",
    summary: "Pending sign-ups for one email",
    description: "Staff admins. The sign-ups still waiting for their link, newest first. Exact email only.",
  })
  @ApiDataListResponse(PendingSignupDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: editors cannot." })
  async list(@Query() query: PendingSignupQueryDto): Promise<PendingSignupDto[]> {
    const rows = await this.prisma.pendingSignup.findMany({
      where: { email: normalizeEmail(query.email), expiresAt: { gt: this.clock.now() } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toPendingSignup);
  }
}
