import { ApiProperty } from "@nestjs/swagger";
import { ContentEntryDto } from "./content-entry.dto";
import { LandingDeployDto } from "./landing-deploy.dto";

/** After a publish or rollback: the entry, and the landing refresh that will show it. */
export class PublishResultDto {
  @ApiProperty({ type: ContentEntryDto })
  entry: ContentEntryDto;

  @ApiProperty({ type: LandingDeployDto, description: "The landing refresh that will show it (joined if one was already queued)." })
  deploy: LandingDeployDto;
}
