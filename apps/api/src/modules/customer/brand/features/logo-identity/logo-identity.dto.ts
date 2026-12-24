import { ApiProperty } from "@nestjs/swagger";

export const IDENTITY_COLOR_STATES = ["set", "unreadable", "full"] as const;
export const IDENTITY_FONT_STATES = ["saved", "suggested", "not_found", "no_credits", "unavailable"] as const;

export class LogoFontsSuggestionDto {
  @ApiProperty({ type: String, nullable: true, description: "A font of `fontChoices` for headings, the closest to the logo's lettering. Null: none.", example: "Cairo" })
  heading: string | null;

  @ApiProperty({ type: String, nullable: true, description: "A font of `fontChoices` for body text. Null: none.", example: "Tajawal" })
  body: string | null;
}

/** What one reading of the main logo gave the brand. Read the brand again for what it holds now. */
export class LogoIdentityDto {
  @ApiProperty({ enum: IDENTITY_COLOR_STATES, enumName: "IdentityColorsState", description: "`set`: the main colour, and the accent when the logo has one, are the logo's. `unreadable`: no colour could be read from it. `full`: the brand holds all the colours it can, so none was added." })
  colors: (typeof IDENTITY_COLOR_STATES)[number];

  @ApiProperty({
    enum: IDENTITY_FONT_STATES,
    enumName: "IdentityFontsState",
    description:
      "`saved`: the brand had no font chosen, so the suggested ones are its fonts now. `suggested`: the brand has fonts, so `suggestion` waits for the person (`brand_saveFonts`). `not_found`: no font of the list came back. `no_credits`: no plan or credits for it. `unavailable`: AI is closed, or the model in use reads no pictures.",
  })
  fonts: (typeof IDENTITY_FONT_STATES)[number];

  @ApiProperty({ type: LogoFontsSuggestionDto, nullable: true, description: "The fonts that suit the logo, with `saved` and `suggested`." })
  suggestion: LogoFontsSuggestionDto | null;

  @ApiProperty({ description: "The credits the fonts used; reading colours uses none.", example: 1 })
  credits: number;
}
