import { Body, Controller, Get, HttpStatus, Post } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNotFoundResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { AskProductDto, ProductOptionsDto, ProductWork, TaskWorkDto, Team } from "@/modules/core/team/team.module";

const refusals = "`team_closed` (flag `agents` off), or the workspace refusals: `account_pending_deletion`, `account_suspended`, `csrf_invalid`.";

/**
 * Asking for work from a product's photos (docs/features/team-roles.md, Product shots and 3D
 * models): product shots, made by the Designer, or a 3D model, made by the Product designer;
 * never from a description alone. No plan gives this work: a person asks here (the product
 * studio asks for 3D models) or confirms the Team lead's proposal. Anyone who can open the workspace.
 */
@ApiTags("team")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: refusals })
@ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`: a workspace the caller cannot open." })
@Controller("workspaces/:workspaceId/team/product-work")
export class ProductController {
  constructor(
    private readonly team: Team,
    private readonly work: ProductWork,
  ) {}

  @Get("options")
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "productWork_options", summary: "What can be asked for from a product's photos now", description: "Whether shots and 3D models can be made now, and how many photos of the product the models in use take (staff choose the models). The page offers no more photos than this." })
  @ApiDataResponse(ProductOptionsDto)
  async options(): Promise<ProductOptionsDto> {
    await this.team.assertOpen();
    return this.work.options();
  }

  @Post()
  @WorkspaceAccess("member")
  @ApiOperation({
    operationId: "productWork_ask",
    summary: "Ask for product shots or a 3D model of a product",
    description:
      "Queues a task of no campaign, the Designer's for shots (`role` `designer`) and the Product designer's for a 3D model (`role` `product`); the worker makes it, and it is read and reviewed like any task (`task_get`, `roleOutputs_list`). Shots: a small set of pictures of the product in the setting the note describes, reviewed like the Designer's pictures. A 3D model: a cheap preview first (`draft.preview`); approving the preview (`task_approve`) makes the full model, and approving that keeps it. Credits are held when each is made, not here: with none left the task waits (`error`).",
  })
  @ApiDataResponse(TaskWorkDto, { status: HttpStatus.CREATED })
  @ApiConflictResponse({ type: ErrorResponse, description: "`role_not_hired`: the Product designer was let go." })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: no photo of the product (`fileIds`, `isNotEmpty`: a product is never drawn from words), shots with no note (`note`, `isNotEmpty`), more than six photos (`arrayMaxSize`), or a file that is not a picture of this workspace (`fileIds`, `exists`)." })
  async ask(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: AskProductDto): Promise<TaskWorkDto> {
    await this.team.assertOpen();
    return this.work.ask(caller.workspaceId!, user.id, { make: body.make, fileIds: body.fileIds ?? [], note: body.note ?? "" });
  }
}
