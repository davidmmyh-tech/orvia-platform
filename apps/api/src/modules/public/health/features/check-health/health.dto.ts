/** What the health routes answer: that the process is up, and which services answered (health-checks.md). */
import { ApiProperty } from "@nestjs/swagger";

export class LivenessDto {
  @ApiProperty({ enum: ["ok"], example: "ok" })
  status: "ok";
}

export class ServiceStatusDto {
  @ApiProperty({ example: "database" })
  name: string;

  @ApiProperty({ example: true })
  up: boolean;
}

export class ReadinessDto {
  @ApiProperty({ type: [ServiceStatusDto] })
  services: ServiceStatusDto[];
}
