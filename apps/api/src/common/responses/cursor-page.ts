import type { Type } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";

/**
 * The one paging shape of the API (api-documentation rule 8): `{ data: { items, nextCursor } }`.
 * Newest or first items come first; pass `nextCursor` back as the endpoint's cursor parameter for
 * the next page. A cursor is opaque: clients never build or compare one.
 *
 *   export class LogPageDto extends CursorPageDto(LogEntryDto) {}
 *   @ApiDataResponse(LogPageDto)
 */
export function CursorPageDto<T>(item: Type<T>) {
  abstract class CursorPage {
    @ApiProperty({ type: [item], description: "This page's items." })
    items: T[];

    @ApiProperty({
      type: String,
      nullable: true,
      description: "Pass it back for the next page; null on the last page.",
      example: "1042",
    })
    nextCursor: string | null;
  }
  return CursorPage;
}
