import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBadRequestResponse, ApiConflictResponse, ApiCookieAuth, ApiForbiddenResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiProperty, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { ErrorResponse } from "@/common/errors/error-response";
import { ApiDataResponse } from "@/common/responses/api-data-response";
import { CurrentMember, manages, type Membership, WorkspaceAccess } from "@/modules/core/accounts/accounts.module";
import { type AuthenticatedUser, CurrentUser } from "@/modules/core/auth/auth.module";
import { BrandColorDto, BrandColorInputDto, BrandFontsDto, BrandKitDto, BrandKits } from "@/modules/core/brand/brand.module";
import { Files, WorkspaceFileDto } from "@/modules/core/files/files.module";
import { FontSuggestionAvailability } from "../../shared/font-suggestion-availability";
import { RedrawAvailability } from "../../shared/redraw-availability";
import { LogoColors } from "../../shared/logo-colors.service";

const workspaceRefusals = "the workspace refusals: `account_pending_deletion`, `account_suspended`";
const writeRefusals = `\`files_closed\` (flag \`brand_assets\` off), \`plan_required\` (adding or saving a file with no plan: it does not fit in the base storage and what was given), \`forbidden\` (a member: only the owner and admins change the brand), or ${workspaceRefusals}.`;

export const LOGO_REDRAW_STATES = ["open", "unavailable"] as const;
export type LogoRedrawState = (typeof LOGO_REDRAW_STATES)[number];

export class BrandLogosDto {
  @ApiProperty({ type: WorkspaceFileDto, nullable: true, description: "The logo as the person uploaded it: what the colours, the fonts and the redraw are read from. Never one of the two below, and never replaced by them." }) uploaded: WorkspaceFileDto | null;
  @ApiProperty({ type: WorkspaceFileDto, nullable: true, description: "The main logo: the Designer's redraw fills it (`brand_redrawLogo`), or a person uploads one." }) main: WorkspaceFileDto | null;
  @ApiProperty({ type: WorkspaceFileDto, nullable: true, description: "The logo for dark backgrounds." }) dark: WorkspaceFileDto | null;
}

export class BrandDto extends BrandKitDto {
  @ApiProperty({ type: BrandLogosDto, description: "Uploaded and replaced with `files_upload` (`kind=logo`, `slot`), removed with `files_delete`." }) logos: BrandLogosDto;
  @ApiProperty({ description: "The caller may change the brand (the account's owner and admins)." }) canEdit: boolean;
  @ApiProperty({ enum: LOGO_REDRAW_STATES, enumName: "LogoRedrawState", description: "Whether the Designer can redraw the main logo now (`brand_redrawLogo`): `open`, or `unavailable` (pictures are off, no picture model that changes a picture is set up, or the AI gate is closed)." })
  redraw: LogoRedrawState;
  @ApiProperty({ enum: LOGO_REDRAW_STATES, enumName: "LogoRedrawState", description: "Whether `brand_identityFromLogo` can also suggest fonts now: `open`, or `unavailable` (AI is closed, or the model in use reads no pictures)." })
  fontSuggestion: LogoRedrawState;
}

/**
 * A workspace's brand (docs/features/brand-assets.md): its logos, colours and fonts. Anyone who
 * can open the workspace reads it; the account's owner and admins change it. Logos and photos
 * are uploaded through the files routes.
 */
@ApiTags("brand")
@ApiCookieAuth("orvistra_customer_session")
@ApiUnauthorizedResponse({ type: ErrorResponse, description: "`unauthorized`" })
@Controller("workspaces/:workspaceId/brand")
export class BrandController {
  constructor(
    private readonly kits: BrandKits,
    private readonly files: Files,
    private readonly logoColors: LogoColors,
    private readonly redraw: RedrawAvailability,
    private readonly fontSuggestion: FontSuggestionAvailability,
  ) {}

  @Get()
  @WorkspaceAccess("member")
  @ApiOperation({ operationId: "brand_get", summary: "The workspace's brand", description: "Its two logos, its colours (oldest first), its fonts and the fonts offered by name. Works with `brand_assets` off." })
  @ApiDataResponse(BrandDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: `One of ${workspaceRefusals}.` })
  async get(@CurrentMember() caller: Membership): Promise<BrandDto> {
    const [kit, logos, canRedraw, canSuggest] = await Promise.all([this.kits.get(caller.workspaceId!), this.files.logos(caller.workspaceId!), this.redraw.now(), this.fontSuggestion.now()]);
    return { ...kit, logos, canEdit: manages(caller.role), redraw: canRedraw ? "open" : "unavailable", fontSuggestion: canSuggest ? "open" : "unavailable" };
  }

  @Put("fonts")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brand_saveFonts", summary: "Save the fonts", description: "The heading and body fonts, by name: from `fontChoices` or any other name. Null clears one. No font file is ever uploaded." })
  @ApiDataResponse(BrandDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  async saveFonts(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BrandFontsDto): Promise<BrandDto> {
    await this.files.assertOpen();
    await this.kits.saveFonts(caller.workspaceId!, user.id, body);
    return this.get(caller);
  }

  @Post("colors")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brand_addColor", summary: "Add a colour", description: "A hex value, with an optional name and role. Only colours with a role reach the team's brief." })
  @ApiDataResponse(BrandColorDto, { status: 201 })
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`: `hex` is not a hex colour (`isHexColor`)." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: "`brand_colors_full`" })
  async addColor(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Body() body: BrandColorInputDto): Promise<BrandColorDto> {
    await this.files.assertOpen();
    return this.kits.addColor(caller.workspaceId!, user.id, body);
  }

  @Post("colors/from-logo")
  @HttpCode(HttpStatus.OK)
  @WorkspaceAccess("admin")
  @ApiOperation({
    operationId: "brand_colorsFromLogo",
    summary: "Take the colours from the main logo",
    description: "Reads the main logo's pixels (no model, no credits) and sets the main colour, and the accent when the logo has a second colour clearly apart: the oldest colour of that role changes, or one is added. Returns the whole brand.",
  })
  @ApiDataResponse(BrandDto)
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiConflictResponse({ type: ErrorResponse, description: "`brand_logo_missing`: no main logo; `brand_logo_unreadable`: not a picture that can be read, or no colour in it; `brand_colors_full`" })
  async colorsFromLogo(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership): Promise<BrandDto> {
    await this.files.assertOpen();
    await this.logoColors.take(caller.workspaceId!, user.id);
    return this.get(caller);
  }

  @Put("colors/:colorId")
  @WorkspaceAccess("admin")
  @ApiOperation({ operationId: "brand_updateColor", summary: "Change a colour", description: "Replaces its hex, name and role." })
  @ApiDataResponse(BrandColorDto)
  @ApiBadRequestResponse({ type: ErrorResponse, description: "`validation_failed`" })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async updateColor(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("colorId", ParseUUIDPipe) colorId: string, @Body() body: BrandColorInputDto): Promise<BrandColorDto> {
    await this.files.assertOpen();
    return this.kits.updateColor(caller.workspaceId!, user.id, colorId, body);
  }

  @Delete("colors/:colorId")
  @WorkspaceAccess("admin")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: "brand_removeColor", summary: "Remove a colour" })
  @ApiNoContentResponse({ description: "Removed." })
  @ApiForbiddenResponse({ type: ErrorResponse, description: writeRefusals })
  @ApiNotFoundResponse({ type: ErrorResponse, description: "`not_found`" })
  async removeColor(@CurrentUser() user: AuthenticatedUser, @CurrentMember() caller: Membership, @Param("colorId", ParseUUIDPipe) colorId: string): Promise<void> {
    await this.files.assertOpen();
    await this.kits.removeColor(caller.workspaceId!, user.id, colorId);
  }
}
