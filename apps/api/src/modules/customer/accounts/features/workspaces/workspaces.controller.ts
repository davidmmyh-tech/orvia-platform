/**
 * The account's owner and admins add, rename and delete workspaces (members-and-workspaces.md).
 * Deleting needs a recent password.
 */
import { Body, Controller, Delete, HttpCode, HttpStatus, Patch, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { Clock } from "@/infra/clock/clock";
import { assertRecentPassword, type AuthenticatedUser, CurrentUser, MeWorkspaceDto } from "@/modules/core/auth/auth.module";
import { AccountAccess, CurrentMember, type Membership, WhenLocked, WorkspaceAccess, WorkspaceNameField } from "@/modules/core/accounts/accounts.module";
import { WorkspacesService } from "./workspaces.service";

export class WorkspaceNameDto {
  @WorkspaceNameField()
  name: string;
}

@ApiTags("workspaces")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`name`: 1 to 80 characters, not only spaces)" })
@Controller()
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly clock: Clock,
  ) {}

  @Post("accounts/:accountId/workspaces")
  @AccountAccess("admin")
  @ApiOperation({ operationId: "workspaces_create", summary: "Add a workspace", description: "The owner and admins open it at once; members only when given access." })
  @ApiDataResponse(MeWorkspaceDto, { status: HttpStatus.CREATED, description: "Created." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`limit_reached` (details: `workspaces` and `max`), `plan_required` (the limit is reached and the account has no plan), `forbidden` (a member) or `csrf_invalid`" })
  create(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: WorkspaceNameDto): Promise<MeWorkspaceDto> {
    return this.workspaces.create(caller.accountId, body.name, user.id);
  }

  @Patch("workspaces/:workspaceId")
  @HttpCode(200)
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "workspaces_rename", summary: "Rename a workspace", description: "The owner or an admin of the workspace's account." })
  @ApiDataResponse(MeWorkspaceDto, { description: "Renamed." })
  rename(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: WorkspaceNameDto): Promise<MeWorkspaceDto> {
    return this.workspaces.rename(this.workspaceIdOf(caller), body.name, user.id);
  }

  @Delete("workspaces/:workspaceId")
  @HttpCode(204)
  @WorkspaceAccess("admin")
  @WhenLocked()
  @ApiOperation({
    operationId: "workspaces_delete",
    summary: "Delete a workspace and its work",
    description: "The owner or an admin, with the password typed in the last 10 minutes (`auth_confirmPassword`). Members who could open it are emailed. The last workspace cannot be deleted: delete the account instead.",
  })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`reauth_required`, `forbidden` (a member) or `csrf_invalid`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`last_workspace`" })
  async delete(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<void> {
    assertRecentPassword(user, this.clock.now());
    await this.workspaces.delete(caller.accountId, this.workspaceIdOf(caller), user.id);
  }

  private workspaceIdOf(caller: Membership): string {
    if (!caller.workspaceId) throw new Error("needs @WorkspaceAccess");
    return caller.workspaceId;
  }
}
