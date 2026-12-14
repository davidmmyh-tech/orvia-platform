import { ApiProperty } from "@nestjs/swagger";
import { ContentEntryDto } from "./content-entry.dto";
import { LandingRefreshDto } from "./landing-refresh.dto";

/** After a publish or rollback: the entry, and the landing refresh that will show it. */
export class PublishResultDto {
  @ApiProperty({ type: ContentEntryDto })
  entry: ContentEntryDto;

  @ApiProperty({ type: LandingRefreshDto, description: "The landing refresh that will show it (joined if one was already queued)." })
  refresh: LandingRefreshDto;
}
