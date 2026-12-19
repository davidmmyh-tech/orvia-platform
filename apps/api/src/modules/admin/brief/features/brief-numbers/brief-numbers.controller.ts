import { Controller, Get } from "@nestjs/common";
import { ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiProperty, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { DailyCounters } from "@/infra/metrics/daily-counters";
import { StaffOnly } from "@/modules/admin/auth/auth.module";
import { Briefs } from "@/modules/core/brief/brief.module";

const DAYS = 30;

export class BriefNumbersDto {
  @ApiProperty({ description: "Every workspace.", example: 40 })
  workspaces: number;

  @ApiProperty({ description: "Workspaces with anything saved in their brief.", example: 31 })
  started: number;

  @ApiProperty({ description: "Workspaces whose required sections are all done.", example: 24 })
  prepared: number;

  @ApiProperty({ description: "Shortcut drafts that gave something to check, in the last 30 days.", example: 18 })
  draftsUsed: number;

  @ApiProperty({ description: "Shortcut drafts that gave nothing usable, in the last 30 days.", example: 2 })
  draftsFailed: number;

  @ApiProperty({ description: "The days the draft counts cover.", example: 30 })
  days: number;
}

/** The brief's numbers for staff (docs/features/workspace-brief.md). Counts only: never a brief's text. */
@ApiTags("brief", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors)" })
@StaffOnly("admin")
@Controller("brief-numbers")
export class BriefNumbersController {
  constructor(
    private readonly briefs: Briefs,
    private readonly counters: DailyCounters,
  ) {}

  @Get()
  @ApiOperation({ operationId: "briefNumbers_get", summary: "Workspace brief numbers", description: "Staff admins. How many workspaces are prepared, and how the shortcut did over the last 30 days." })
  @ApiDataResponse(BriefNumbersDto)
  async get(): Promise<BriefNumbersDto> {
    const [numbers, counts] = await Promise.all([this.briefs.numbers(), this.counters.read(DAYS)]);
    const total = (series: number[]) => series.reduce((sum, value) => sum + value, 0);
    return { ...numbers, draftsUsed: total(counts.series.brief_drafts_used), draftsFailed: total(counts.series.brief_drafts_failed), days: DAYS };
  }
}
