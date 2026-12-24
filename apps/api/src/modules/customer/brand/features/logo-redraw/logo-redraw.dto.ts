import { ApiProperty } from "@nestjs/swagger";
import { WorkspaceFileDto } from "@/modules/core/files/files.module";

export const LOGO_MISSING = ["no_credits", "no_space", "failed"] as const;
const missing = "Why it is null: `no_credits` (the credits left did not cover it; nothing was drawn or charged for it), `no_space` (it was drawn and does not fit in the storage the account has) or `failed` (it was drawn and did not come out). The logo that was in that place stays.";

/** What the Designer drew from the uploaded logo: each version that came out is the brand's logo in its place now. */
export class LogoRedrawDto {
  @ApiProperty({ type: WorkspaceFileDto, nullable: true, description: "The brand's main logo now: the uploaded one redrawn, a transparent PNG. Null when this version was not made." })
  main: WorkspaceFileDto | null;

  @ApiProperty({ type: WorkspaceFileDto, nullable: true, description: "The brand's logo for dark backgrounds now: a transparent PNG. Null when this version was not made." })
  dark: WorkspaceFileDto | null;

  @ApiProperty({ enum: LOGO_MISSING, enumName: "LogoVersionMissing", nullable: true, description: missing })
  mainMissing: (typeof LOGO_MISSING)[number] | null;

  @ApiProperty({ enum: LOGO_MISSING, enumName: "LogoVersionMissing", nullable: true, description: missing })
  darkMissing: (typeof LOGO_MISSING)[number] | null;

  @ApiProperty({ description: "The credits the redraw used.", example: 12 })
  credits: number;
}
