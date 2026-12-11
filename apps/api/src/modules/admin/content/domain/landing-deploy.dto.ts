import { ApiProperty } from "@nestjs/swagger";
import { LandingDeployStatus } from "../../../../generated/prisma/enums";
import type { Prisma } from "../../../../generated/prisma/client";

/** One landing refresh, as the deploy status list shows it. */
export class LandingDeployDto {
  @ApiProperty({ example: "3f0c2b8e-6a7d-4f55-9a8e-1f2b3c4d5e6f", format: "uuid" })
  id: string;

  @ApiProperty({
    enum: LandingDeployStatus,
    enumName: "LandingDeployStatus",
    example: "succeeded",
    description: "`skipped`: no landing revalidate URL is configured on this server.",
  })
  status: LandingDeployStatus;

  @ApiProperty({ description: "Calls to the landing revalidate endpoint so far.", example: 1, minimum: 0 })
  attempts: number;

  @ApiProperty({
    description: "Why the last call failed: `hook_timeout`, `hook_unreachable` or `hook_status_<http status>`.",
    example: null,
    nullable: true,
    type: String,
  })
  errorCode: string | null;

  @ApiProperty({ description: "ISO 8601 UTC.", example: "2026-12-10T09:31:00.000Z" })
  requestedAt: string;

  @ApiProperty({ description: "Who published. Null when requested on the server.", example: "Test Editor", nullable: true, type: String })
  requestedByName: string | null;

  @ApiProperty({ description: "ISO 8601 UTC; null while queued or running.", example: "2026-12-10T09:31:05.000Z", nullable: true, type: String })
  finishedAt: string | null;
}

export const deployInclude = { requestedBy: { select: { displayName: true } } } as const satisfies Prisma.LandingDeployInclude;

type DeployRow = Prisma.LandingDeployGetPayload<{ include: typeof deployInclude }>;

export function toLandingDeploy(deploy: DeployRow): LandingDeployDto {
  return {
    id: deploy.id,
    status: deploy.status,
    attempts: deploy.attempts,
    errorCode: deploy.errorCode,
    requestedAt: deploy.requestedAt.toISOString(),
    requestedByName: deploy.requestedBy?.displayName ?? null,
    finishedAt: deploy.finishedAt?.toISOString() ?? null,
  };
}
