import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiCookieAuth, ApiForbiddenResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { type AuthenticatedStaff, CurrentStaff, StaffOnly } from "@/modules/admin/auth/auth.module";
import { Packages, VatNoteDto } from "@/modules/core/packages/packages.module";

/** What prices include. A note shown with prices and on receipts; the system never calculates VAT. */
@ApiTags("packages", "admin")
@ApiCookieAuth("orvistra_staff_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("vat-note")
export class VatNoteController {
  constructor(private readonly packages: Packages) {}

  @Get()
  @ApiOperation({ operationId: "vatNote_get", summary: "VAT note", description: "Any staff member. The note, or null." })
  @ApiDataResponse(VatNoteDto)
  get(): Promise<VatNoteDto> {
    return this.packages.vatNote();
  }

  @Put()
  @StaffOnly("admin")
  @ApiOperation({ operationId: "vatNote_update", summary: "Change the VAT note", description: "Staff admins. Null removes the note. The landing refreshes. Recorded as `vat_note.updated` when it changed." })
  @ApiDataResponse(VatNoteDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: "`forbidden` (editors) or `csrf_invalid`" })
  update(@Body() body: VatNoteDto, @CurrentStaff() actor: AuthenticatedStaff): Promise<VatNoteDto> {
    return this.packages.setVatNote(body, actor.id);
  }
}
