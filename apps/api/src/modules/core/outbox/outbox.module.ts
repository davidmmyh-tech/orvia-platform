/**
 * The outbox (docs/features/outbox.md): what a committed change still owes outside the database,
 * written with the change and sent at least once.
 */
import { Module } from "@nestjs/common";
import { Outbox } from "./domain/outbox";

export { outboxRules } from "./retention";

/** Public surface for other modules (they import only this file). */
export { Outbox, type OutboxSender, type OutboxWriter } from "./domain/outbox";
export { OutboxFailure } from "./domain/outbox-rules";
export { OutboxMessageDto, OutboxNumbersDto, OutboxPageDto } from "./domain/outbox.dto";

/** One instance however many modules import it: one registry of senders. */
@Module({ providers: [Outbox], exports: [Outbox] })
export class OutboxModule {}
