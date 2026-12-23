import { ApiProperty } from "@nestjs/swagger";

/** A ticket to open the live connection (docs/features/realtime.md). */
export class RealtimeTicketDto {
  @ApiProperty({ description: "Shown once in the socket's handshake (`auth.ticket`). Opens one connection." })
  ticket!: string;

  @ApiProperty({ example: 60, description: "Seconds it can still be used." })
  expiresInSeconds!: number;
}
