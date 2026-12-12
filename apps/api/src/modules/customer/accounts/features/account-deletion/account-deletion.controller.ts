import { Controller, Delete, Get, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { Clock } from "../../../../../infra/clock/clock";
import { assertRecentPassword, type AuthenticatedUser, CurrentUser } from "../../../auth/auth.module";
import { AccountAccess, CurrentMember, DuringDeletion } from "../../domain/account-access.guard";
import { AccountDeletions } from "../../domain/account-deletions";
import { AccountDeletionDto, ScheduledDeletionDto } from "../../domain/deletion.dto";
import type { Membership } from "../../domain/membership";

@ApiTags("accounts")
@ApiCookieAuth("orvia_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId/deletion")
export class AccountDeletionController {
  constructor(
    private readonly deletions: AccountDeletions,
    private readonly clock: Clock,
  ) {}

  @Get()
  @AccountAccess("owner")
  @DuringDeletion()
  @ApiOperation({ operationId: "accounts_deletion", summary: "What deleting the account deletes", description: "Before asking: what would go. While scheduled: what will go, and when." })
  @ApiDataResponse(AccountDeletionDto)
  preview(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<AccountDeletionDto> {
    return this.deletions.preview(user.id, caller.accountId);
  }

  @Post()
  @AccountAccess("owner")
  @ApiOperation({
    operationId: "accounts_requestDeletion",
    summary: "Delete the account after 14 days",
    description: "Needs the password typed in the last 10 minutes (`auth_confirmPassword`). The owner only. The account stops at once; the owner can cancel until the date. Their user goes with it when they are in no other account.",
  })
  @ApiDataResponse(ScheduledDeletionDto, { status: HttpStatus.CREATED, description: "Scheduled." })
  async request(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<ScheduledDeletionDto> {
    assertRecentPassword(user, this.clock.now());
    return { dueAt: await this.deletions.request(user, caller.accountId) };
  }

  @Delete()
  @HttpCode(204)
  @AccountAccess("owner")
  @DuringDeletion()
  @ApiOperation({ operationId: "accounts_cancelDeletion", summary: "Cancel the account's deletion", description: "The account works again, as it was. Members are emailed. `not_found` when nothing is scheduled." })
  @ApiNoContentResponse({ description: "Canceled." })
  async cancel(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    await this.deletions.cancel(user.id, caller.accountId);
  }
}
