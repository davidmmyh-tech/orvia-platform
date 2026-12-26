/** What the chat suggests, as it is answered (docs/features/ai-and-chat.md, Suggestions). */
import { ApiProperty } from "@nestjs/swagger";
import { SUGGESTION_KINDS, type SuggestionKind, SUGGESTIONS_MAX } from "./suggestion-rules";

export class SuggestionNameDto {
  @ApiProperty({ example: "Leather tote" })
  en: string;

  @ApiProperty({ example: "شنطة جلد" })
  ar: string;
}

export class SuggestionDto {
  @ApiProperty({
    enum: SUGGESTION_KINDS,
    enumName: "SuggestionKind",
    description: "`discount_ending`, `discount_starting`: a discount ends or starts within 7 days. `new_product`: published in the last 14 days. All three only while no campaign names it. `quiet_week`: a social account is connected and no post is planned for the next 7 days.",
  })
  kind: SuggestionKind;

  @ApiProperty({ description: "What it is about: the discount's or product's id, or the week's Monday. With `kind`, what the app remembers when a person puts one aside." })
  ref: string;

  @ApiProperty({ type: SuggestionNameDto, description: "What it is about, in the business's words; a language it was not written in is empty. A discount's code, when it has one, in both." })
  name: SuggestionNameDto;

  @ApiProperty({ type: String, format: "date-time", nullable: true, description: "When the discount starts or ends." })
  at: Date | null;
}

export class SuggestionListDto {
  @ApiProperty({ type: [SuggestionDto], description: `What matters most first, one of a kind, at most ${SUGGESTIONS_MAX}. Often empty.` })
  items: SuggestionDto[];
}
