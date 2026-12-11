import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class ErrorDetail {
  @ApiProperty({ description: "Path of the invalid field, for example `hero.headline.ar`.", example: "email" })
  field: string;

  @ApiProperty({ description: "The rule that failed, as a key the app can translate.", example: "isEmail" })
  rule: string;
}

/** The body of every error response. */
export class ErrorResponse {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ description: "Stable code the apps translate.", example: "validation_failed" })
  errorCode: string;

  @ApiProperty({ description: "For developers only. Never shown to users.", example: "Validation failed" })
  message: string;

  @ApiProperty({ description: "Matches the x-request-id header and the logs.", example: "6f1c2a8e-0b7d-4c55-9a8e-1f2b3c4d5e6f" })
  requestId: string;

  @ApiPropertyOptional({
    type: [ErrorDetail],
    description: "`validation_failed`: the invalid fields. `service_unavailable` from readiness: each service that is down (`rule: \"down\"`).",
  })
  details?: ErrorDetail[];
}
