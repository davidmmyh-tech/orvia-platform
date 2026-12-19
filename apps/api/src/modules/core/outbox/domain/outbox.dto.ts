import { ApiProperty } from "@nestjs/swagger";

/** What staff see of the outbox (docs/features/outbox.md). */
export class OutboxNumbersDto {
  @ApiProperty({ description: "Rows not sent yet and still being tried." })
  waiting!: number;

  @ApiProperty({ description: "Rows that stopped being tried and wait for staff." })
  failed!: number;

  @ApiProperty({ type: String, nullable: true, description: "When the oldest row still being tried was written; null when none is." })
  oldestWaitingAt!: string | null;
}

export class OutboxMessageDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ description: "What it is (`store.changed`)." })
  kind!: string;

  @ApiProperty({ type: "object", additionalProperties: true, description: "Its payload: ids only." })
  payload!: Record<string, unknown>;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty({ description: "Sends that failed." })
  attempts!: number;

  @ApiProperty({ type: String, nullable: true, description: "Stable code of the last failure." })
  lastError!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "When it stopped being tried." })
  failedAt!: string | null;
}

export class OutboxPageDto {
  @ApiProperty({ type: OutboxNumbersDto })
  numbers!: OutboxNumbersDto;

  @ApiProperty({ type: [OutboxMessageDto], description: "The rows that stopped being tried, newest first (at most 100)." })
  failed!: OutboxMessageDto[];
}
