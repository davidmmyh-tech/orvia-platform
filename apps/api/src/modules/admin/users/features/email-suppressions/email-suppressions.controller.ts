import { Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { PinoLogger } from "nestjs-pino";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../../infra/audit/audit.module";
import { normalizeEmail } from "../../../../customer/auth/auth.module";
import { emailHash, EmailSuppressions, hashPrefix } from "../../../../customer/notifications/notifications.module";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { SuppressionDto, SuppressionQueryDto } from "../../domain/customer-account.dto";
import { UsersEvent } from "../../domain/users.events";

/** Staff admins look up and lift email suppressions, by exact address only (admin-views-bounces-and-recovery.md). */
@ApiTags("users", "admin")
@ApiCookieAuth("orvia_staff_session")
@StaffOnly("admin")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("email-suppressions")
export class EmailSuppressionsController {
  constructor(
    private readonly suppressions: EmailSuppressions,
    private readonly audit: AuditLog,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EmailSuppressionsController.name);
  }

  @Get()
  @ApiOperation({ operationId: "emailSuppressions_get", summary: "Is this address suppressed?", description: "Staff admins. Exact address only: suppressions are stored as hashes, so they cannot be listed." })
  @ApiDataResponse(SuppressionDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: editors cannot." })
  async get(@Query() query: SuppressionQueryDto): Promise<SuppressionDto> {
    const email = normalizeEmail(query.email);
    const found = await this.suppressions.find(email);
    return { email, suppressed: !!found, reason: found?.reason ?? null, since: found ? found.createdAt.toISOString() : null };
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: "emailSuppressions_remove",
    summary: "Lift a suppression",
    description: "Staff admins, when the person fixed their mailbox. Emails go out again. The provider may keep its own list: lift it there too. Recorded as `email_suppression.removed`.",
  })
  @ApiNoContentResponse({ description: "Lifted." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: not suppressed." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  async remove(@Query() query: SuppressionQueryDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    const hash = emailHash(query.email);
    if (!(await this.suppressions.lift(query.email))) throw new NotFoundException("Not suppressed");
    await this.audit.record({ actor: staffActor(actor.id), action: AuditAction.emailSuppressionRemoved, target: { type: AuditTarget.emailSuppression, id: hash } });
    this.logger.info({ event: UsersEvent.suppressionLifted, emailHash: hashPrefix(hash), actorId: actor.id }, "Email suppression lifted by staff");
  }
}
