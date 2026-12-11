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
