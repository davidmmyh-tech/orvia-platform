/** The templates a store may choose, as the dashboard shows them (docs/features/sites/templates.md, "Changing template"). */
import { ApiExtraModels, ApiProperty, getSchemaPath } from "@nestjs/swagger";
import { IsIn } from "class-validator";
import { StorePictureDto, StoreVideoDto } from "./site.dto";
import { TEMPLATE_KEYS } from "./site-rules";

@ApiExtraModels(StorePictureDto, StoreVideoDto)
export class SiteTemplateDto {
  @ApiProperty({ example: "showcase", description: "The template's key in `@orvistra/templates`, where its name is." })
  key!: string;

  @ApiProperty({ description: "The version of its settings' schema these settings are in." })
  version!: number;

  @ApiProperty({ description: "Whether the store has settings of its own kept in it: once it left this one, they are what the Web designer may adapt from (`from` in `store_fillSite`)." })
  saved!: boolean;

  @ApiProperty({ type: Object, additionalProperties: true, description: "The store's settings in it: the store's own now for the one it uses, those it saved there before, or what it would start with." })
  settings!: Record<string, unknown>;

  @ApiProperty({ type: Object, additionalProperties: { $ref: getSchemaPath(StorePictureDto) }, description: "The pictures its pages would show, by file id." })
  pictures!: Record<string, StorePictureDto>;

  @ApiProperty({ type: [String], format: "uuid", description: "The 3D models its pages would show, by file id." })
  models!: string[];

  @ApiProperty({ type: Object, additionalProperties: { $ref: getSchemaPath(StoreVideoDto) }, description: "The videos its pages would show, by file id." })
  videos!: Record<string, StoreVideoDto>;

  @ApiProperty({ type: String, nullable: true, example: "https://demo.stores.example/showcase", description: "Its sample store (docs/features/sites/demo.md), in its default language; add `/ar` for Arabic. Null where the stores' address is not set, and for a design made for this account, which has no public sample store." })
  demo!: string | null;
}

export class SiteTemplatesDto {
  @ApiProperty({ example: "essential", description: "The template the store uses." })
  current!: string;

  @ApiProperty({ type: [SiteTemplateDto], description: "Every template the store may choose, the one it uses included." })
  templates!: SiteTemplateDto[];

  @ApiProperty({ description: "Whether a change shows to the public at once: the store is published and not suspended." })
  public!: boolean;

  @ApiProperty({ description: "Whether the caller may change the template: the account's owner and admins." })
  canEdit!: boolean;
}

export class ChooseTemplateDto {
  @ApiProperty({ enum: TEMPLATE_KEYS, example: "showcase", description: "A template the store may choose: a public one, or one made for its account. Another is refused (`validation_failed`, `template`: `not_choosable`)." })
  @IsIn(TEMPLATE_KEYS)
  template!: string;
}
