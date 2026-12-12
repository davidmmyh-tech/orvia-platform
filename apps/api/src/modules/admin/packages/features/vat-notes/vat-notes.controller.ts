import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "../../../../../common/errors/error-response";
import { ApiDataResponse } from "../../../../../common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "../../../auth/auth.module";
import { VatNotesDto } from "../../domain/package.dto";
import { Packages } from "../../domain/packages";

/** What each region's prices include. A note shown with prices; the system never calculates VAT. */
@ApiTags("packages", "admin")
@ApiCookieAuth("orvia_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("vat-notes")
export class VatNotesController {
  constructor(private readonly packages: Packages) {}

  @Get()
  @ApiOperation({ operationId: "vatNotes_get", summary: "VAT notes", description: "Any staff member. Each region's note, or null." })
  @ApiDataResponse(VatNotesDto)
  get(): Promise<VatNotesDto> {
    return this.packages.vatNotes();
  }

  @Put()
  @StaffOnly("admin")
  @ApiOperation({ operationId: "vatNotes_update", summary: "Change the VAT notes", description: "Staff admins. Both regions at once; null removes a note. The landing refreshes. Recorded as `vat_note.updated` per region changed." })
  @ApiDataResponse(VatNotesDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  update(@Body() body: VatNotesDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<VatNotesDto> {
    return this.packages.setVatNotes(body, actor.id);
  }
}
