/**
 * The account's members: listing them, setting a member's role and workspaces, removing someone, and
 * leaving (members-and-workspaces.md).
 */
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataListResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AccountAccess, CurrentMember, DuringDeletion, type Membership } from "@/modules/core/accounts/accounts.module";
import { MemberDto, SetAccessDto, SetRoleDto } from "./members.dto";
import { MembersService } from "./members.service";

@ApiTags("members")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("accounts/:accountId")
export class MembersController {
  constructor(private readonly service: MembersService) {}

  @Get("members")
  @AccountAccess("admin")
  @ApiOperation({ operationId: "members_list", summary: "List the account's members", description: "The owner and admins." })
  @ApiDataListResponse(MemberDto, { description: "The owner, then admins, then members, each by joining date." })
  list(@CurrentMember() caller: Membership): Promise<MemberDto[]> {
    return this.service.list(caller.accountId);
  }

  @Put("members/:memberId/workspaces")
  @HttpCode(204)
  @AccountAccess("admin")
  @ApiOperation({ operationId: "members_setAccess", summary: "Set which workspaces a member opens", description: "Replaces the list. Applies from the member's next request. Not for the owner or an admin, who open all (`forbidden`)." })
  @ApiNoContentResponse({ description: "Saved." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (empty, repeated or not a workspace of this account: `workspaceIds`)" })
  async setAccess(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("memberId") memberId: string, @Body() body: SetAccessDto): Promise<void> {
    await this.service.setAccess(caller, user.id, memberId, body.workspaceIds);
  }

  @Delete("members/:memberId")
  @HttpCode(204)
  @AccountAccess("admin")
  @ApiOperation({ operationId: "members_remove", summary: "Remove someone from the account", description: "They lose the account at their next request and get an email. Their user stays. Only the owner removes an admin (`forbidden`)." })
  @ApiNoContentResponse({ description: "Removed." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`owner_cannot_leave`: the owner's row." })
  async remove(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("memberId") memberId: string): Promise<void> {
    await this.service.remove(caller, user.id, memberId);
  }

  @Put("members/:memberId/role")
  @HttpCode(204)
  @AccountAccess("owner")
  @ApiOperation({ operationId: "members_setRole", summary: "Make someone an admin or a member", description: "The owner only. They are emailed. Made a member, they keep every workspace until it is changed." })
  @ApiNoContentResponse({ description: "Saved, or already that role." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`role`)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`owner_cannot_leave`: the owner's row." })
  async setRole(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("memberId") memberId: string, @Body() body: SetRoleDto): Promise<void> {
    await this.service.setRole(caller, user, memberId, body.role);
  }

  @Post("leave")
  @HttpCode(204)
  @AccountAccess("member")
  @DuringDeletion()
  @ApiOperation({ operationId: "members_leave", summary: "Leave the account", description: "Admins and members. Not the owner (`owner_cannot_leave`), who deletes the account instead." })
  @ApiNoContentResponse({ description: "Left." })
  @ApiConflictResponse({ type: ErrorResponse, description: "`owner_cannot_leave`" })
  async leave(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    await this.service.leave(caller, user.id);
  }
}
