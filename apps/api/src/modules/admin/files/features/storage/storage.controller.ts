import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Query } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, Max, Min } from "class-validator";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { SetStorageSettingsDto, StorageChecks, StorageNumbers, StorageNumbersDto, StorageSettings, StorageSettingsDto, WorkspaceStoragePageDto } from "@/modules/core/files/files.module";

export class StorageWorkspacesQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}

export class RunStorageCheckDto {
  @ApiPropertyOptional({ description: "Remove blobs with no row even when there are too many for the check to remove on its own. Only after looking at why.", default: false })
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class StorageCheckRequestedDto {
  @ApiProperty({ description: "The worker runs it; read `storage_get` again for its result." }) queued: boolean;
}

export class DeletionsRetriedDto {
  @ApiProperty({ description: "Blob removals put back in line.", example: 3 }) count: number;
}

/** File storage for staff: numbers, the last check, and the two things staff can start. Counts and ids only: never a file's name or bytes. */
@ApiTags("storage", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
@StaffOnly("admin")
@Controller("storage")
export class StorageController {
  constructor(
    private readonly numbers: StorageNumbers,
    private readonly checks: StorageChecks,
    private readonly settings: StorageSettings,
  ) {}

  @Get("settings")
  @ApiOperation({ operationId: "storage_getSettings", summary: "Storage settings", description: "Staff admins. The base storage every account has, and the days a file the team made waits to be saved. Never saved: the defaults, with revision 0." })
  @ApiDataResponse(StorageSettingsDto)
  getSettings(): Promise<StorageSettingsDto> {
    return this.settings.get();
  }

  @Put("settings")
  @ApiOperation({
    operationId: "storage_saveSettings",
    summary: "Change the storage settings",
    description:
      "Staff admins. The base storage applies to every account at once, with or without a plan. The days apply to files made after the change. Writes the audit event `storage.settings_updated` with both values before and after.",
  })
  @ApiDataResponse(StorageSettingsDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiConflictResponse({ type: ErrorResponse, description: "`conflict`: saved by someone else since it was read." })
  saveSettings(@Body() body: SetStorageSettingsDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<StorageSettingsDto> {
    return this.settings.save(body, actor.id);
  }

  @Get()
  @ApiOperation({ operationId: "storage_get", summary: "File storage numbers", description: "Staff admins. What is stored, what is waiting or stuck, 30 days of upload counts, and the last check of storage against the database." })
  @ApiDataResponse(StorageNumbersDto)
  get(): Promise<StorageNumbersDto> {
    return this.numbers.numbers();
  }

  @Get("workspaces")
  @ApiOperation({ operationId: "storage_workspaces", summary: "Storage by workspace", description: "Staff admins. The workspaces that keep files, the ones that take the most first, 25 a page." })
  @ApiDataResponse(WorkspaceStoragePageDto)
  workspaces(@Query() query: StorageWorkspacesQueryDto): Promise<WorkspaceStoragePageDto> {
    return this.numbers.workspaces(query.page ?? 1);
  }

  @Post("checks")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "storage_runCheck",
    summary: "Check storage against the database now",
    description:
      "Staff admins. Queues the nightly check to run now: it removes blobs with no row and reports files with no blob. When more than 20 blobs and more than half of all have no row, it removes none (`held`) unless `force` is true. Writes the audit event `storage.check_requested`.",
  })
  @ApiDataResponse(StorageCheckRequestedDto)
  async runCheck(@Body() body: RunStorageCheckDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<StorageCheckRequestedDto> {
    await this.checks.requestRun(actor.id, body.force === true);
    return { queued: true };
  }

  @Post("deletions/retry")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: "storage_retryDeletions",
    summary: "Try stuck blob removals again",
    description: "Staff admins. Deleted files' blobs that could not be removed after 20 tries go back in line. Writes the audit event `storage.deletions_retried` with the count.",
  })
  @ApiDataResponse(DeletionsRetriedDto)
  async retryDeletions(@CurrentStaff() actor: AuthenticatedStaff): Promise<DeletionsRetriedDto> {
    return { count: await this.checks.retryStuckDeletions(actor.id) };
  }
}
