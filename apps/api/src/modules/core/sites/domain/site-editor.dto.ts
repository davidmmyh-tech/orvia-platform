/** A store's site as the dashboard's editor reads and changes it (docs/features/sites/editor.md). */
import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsObject, IsString, MaxLength, Min } from "class-validator";
import { StoreSiteDto } from "./site.dto";

export class StoreSiteEditorDto extends StoreSiteDto {
  @ApiProperty({ description: "Whether the caller may change the site: the account's owner and admins." })
  canEdit!: boolean;

  @ApiProperty({ type: [String], description: "The fonts on offer for a font setting, as in the brand kit." })
  fontChoices!: string[];
}

export class SaveStoreSiteDto {
  @ApiProperty({ example: "essential", description: "The template the editor is showing. Refused with `site_out_of_date` when it is not the store's." })
  @IsString()
  @MaxLength(60)
  template!: string;

  @ApiProperty({ description: "The version of the template's schema the editor is showing. Refused with `site_out_of_date` when it is not the current one." })
  @IsInt()
  @Min(1)
  version!: number;

  @ApiProperty({
    type: Object,
    additionalProperties: true,
    description:
      "The settings that changed, by the path of the template's field (`home.hero.title`), each with its whole new value: a text's two languages together, a link whole, a list whole. Settings not named stay as they are.",
    example: { "home.hero.title": { en: "Bags that last", ar: "" } },
  })
  @IsObject()
  changes!: Record<string, unknown>;
}
