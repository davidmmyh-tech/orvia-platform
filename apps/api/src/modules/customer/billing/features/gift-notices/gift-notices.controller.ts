import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { AccountAccess, CurrentMember, type Membership } from "@/modules/core/accounts/accounts.module";
import { GiftNoticesDto, Gifts } from "@/modules/core/entitlements/entitlements.module";

/** The notice of a gift, shown once to each of the account's owner and admins (gifts.md). */
@ApiTags("billing")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden`: not the account's owner or an admin; or `csrf_invalid`." })
@Controller("accounts/:accountId/gift-notices")
export class GiftNoticesController {
  constructor(private readonly gifts: Gifts) {}

  @Get()
  @AccountAccess("admin")
  @ApiOperation({
    operationId: "giftNotices_list",
    summary: "Gifts this person has not been shown yet",
    description: "The account's owner and admins. Gifts given since they joined the account, not taken back, that they have not marked as seen; oldest first, at most 20.",
  })
  @ApiDataResponse(GiftNoticesDto)
  list(@CurrentMember() caller: Membership): Promise<GiftNoticesDto> {
    return this.gifts.unseen(caller.accountId, caller.memberId);
  }

  @Post("seen")
  @HttpCode(204)
  @AccountAccess("admin")
  @ApiOperation({ operationId: "giftNotices_markSeen", summary: "Mark every gift notice as seen", description: "For this person only: the notice is not shown to them again. Others still see theirs. Doing it twice changes nothing." })
  @ApiNoContentResponse({ description: "Marked." })
  async markSeen(@CurrentMember() caller: Membership): Promise<void> {
    await this.gifts.markSeen(caller.accountId, caller.memberId);
  }
}
