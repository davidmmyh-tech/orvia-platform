import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataListResponse, ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { ArchivePackageDto, CreatePackageDto, PackageDto, ReorderPackagesDto, SetCardDto, SetPricesDto, UpdatePackageDto } from "../../domain/package.dto";
import { Packages } from "../../domain/packages";

const adminOnly = "`forbidden`: editors cannot change packages or prices.";
const versionConflict = "`package_version_conflict`: someone saved since `revision`; reload.";
const notPublishable = "`package_not_publishable`: `details` lists what is missing (`name.ar`, `prices.global`, each `required`).";

/**
 * Packages, prices and landing cards (billing/packages-and-prices.md). Any staff member reads
 * them; only staff admins change them.
 */
@ApiTags("packages", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("packages")
export class ManagePackagesController {
  constructor(private readonly packages: Packages) {}

  @Get()
  @ApiOperation({ operationId: "packages_list", summary: "Packages", description: "Any staff member. Every package in order, at its current version." })
  @ApiDataListResponse(PackageDto)
  list(): Promise<PackageDto[]> {
    return this.packages.list();
  }

  @Put("order")
  @StaffOnly("admin")
  @ApiOperation({ operationId: "packages_reorder", summary: "Reorder packages", description: "Staff admins. The order the dashboard's plan page uses. Recorded as `package.reordered`." })
  @ApiDataListResponse(PackageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: the list is not every package once; reload." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  reorder(@Body() body: ReorderPackagesDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto[]> {
    return this.packages.reorder(body.packageIds, actor.id);
  }

  @Get(":packageId")
  @ApiOperation({ operationId: "packages_get", summary: "One package", description: "Any staff member. Its current version, what publishing still needs, and its versions." })
  @ApiDataResponse(PackageDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  get(@Param("packageId", new ParseUUIDPipe()) packageId: string): Promise<PackageDto> {
    return this.packages.get(packageId);
  }

  @Post()
  @StaffOnly("admin")
  @ApiOperation({ operationId: "packages_create", summary: "Create a package", description: "Staff admins. A draft, last in the list; nothing public changes until it is published. Recorded as `package.created`." })
  @ApiDataResponse(PackageDto, { status: HttpStatus.CREATED })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (key shape, both names filled)" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`package_key_taken`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  create(@Body() body: CreatePackageDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto> {
    return this.packages.create(body, actor.id);
  }

  @Patch(":packageId")
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "packages_update",
    summary: "Change a package's details, limits or rollover",
    description:
      "Staff admins. A draft changes in place; an active package gets a new version, live at once for the landing and new subscribers, and the landing refreshes. Archived packages are read-only (`conflict`). Recorded as `package.updated`.",
  })
  @ApiDataResponse(PackageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`rollover.cap`, `rollover.enabled` with unlimited credits, `limits.*.max`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: `${versionConflict} ${notPublishable} (an active package cannot lose what it has). \`conflict\`: archived.` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  update(@Param("packageId", new ParseUUIDPipe()) packageId: string, @Body() body: UpdatePackageDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto> {
    return this.packages.update(packageId, body, actor.id);
  }

  @Put(":packageId/card")
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "packages_setCard",
    summary: "Set a package's landing card",
    description:
      "Staff admins. Features, button text and `highlighted`. Display copy, not what is sold: saved in place, never a new version. An active package's card is live at once and the landing refreshes. Recorded as `package.card_updated` with the fields changed.",
  })
  @ApiDataResponse(PackageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: `${versionConflict} ${notPublishable} (an active package keeps a feature and the button text). \`conflict\`: archived.` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  setCard(@Param("packageId", new ParseUUIDPipe()) packageId: string, @Body() body: SetCardDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto> {
    return this.packages.setCard(packageId, body, actor.id);
  }

  @Put(":packageId/prices")
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "packages_setPrices",
    summary: "Set a package's prices",
    description:
      "Staff admins. Every region and period at once; one left out is not sold. Amounts are final (VAT is a note, never added). Versions and refresh as packages_update. Recorded as `package.prices_changed`.",
  })
  @ApiDataResponse(PackageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed` (`prices.<n>.amount`, a cell twice: `duplicate`)" })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: `${versionConflict} ${notPublishable} (an active package keeps a price in each region). \`conflict\`: archived.` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  setPrices(@Param("packageId", new ParseUUIDPipe()) packageId: string, @Body() body: SetPricesDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto> {
    return this.packages.setPrices(packageId, body, actor.id);
  }

  @Post(":packageId/publish")
  @HttpCode(HttpStatus.OK)
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "packages_publish",
    summary: "Publish a draft",
    description: "Staff admins. Needs names and descriptions in both languages, every limit, a price in each region, and a landing card (a feature and the button text). Shown on the landing in the packages' order. Recorded as `package.published`.",
  })
  @ApiDataResponse(PackageDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: `${notPublishable} \`conflict\`: not a draft.` })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  publish(@Param("packageId", new ParseUUIDPipe()) packageId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto> {
    return this.packages.publish(packageId, actor.id);
  }

  @Post(":packageId/archive")
  @HttpCode(HttpStatus.OK)
  @StaffOnly("admin")
  @ApiOperation({
    operationId: "packages_archive",
    summary: "Archive a package",
    description:
      "Staff admins. No new subscribers; it leaves the landing. Subscribers keep it until renewal, then move to the replacement, or end without one (part C). Never deleted. Recorded as `package.archived`.",
  })
  @ApiDataResponse(PackageDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `replacementId` is not another active package." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: not active." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  archive(@Param("packageId", new ParseUUIDPipe()) packageId: string, @Body() body: ArchivePackageDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto> {
    return this.packages.archive(packageId, body, actor.id);
  }

  @Post(":packageId/restore")
  @HttpCode(HttpStatus.OK)
  @StaffOnly("admin")
  @ApiOperation({ operationId: "packages_restore", summary: "Restore an archived package", description: "Staff admins. Active again, with no replacement. Recorded as `package.restored`." })
  @ApiDataResponse(PackageDto)
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: not archived." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  restore(@Param("packageId", new ParseUUIDPipe()) packageId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<PackageDto> {
    return this.packages.restore(packageId, actor.id);
  }

  @Delete(":packageId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @StaffOnly("admin")
  @ApiOperation({ operationId: "packages_delete", summary: "Delete a draft", description: "Staff admins. Drafts only: a published package is archived instead. Recorded as `package.deleted`." })
  @ApiNoContentResponse({ description: "Deleted." })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: not a draft." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: `${adminOnly} Or \`csrf_invalid\`.` })
  remove(@Param("packageId", new ParseUUIDPipe()) packageId: string, @CurrentStaff() actor: AuthenticatedStaff): Promise<void> {
    return this.packages.remove(packageId, actor.id);
  }
}
