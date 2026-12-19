/** The worker's side of the outbox (docs/features/outbox.md): the round that sends what is left. */
import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { OUTBOX_QUEUE, OutboxProcessor } from "./jobs/outbox.processor";
import { OutboxModule } from "./outbox.module";

@Module({ imports: [BullModule.registerQueue({ name: OUTBOX_QUEUE }), OutboxModule], providers: [OutboxProcessor] })
export class OutboxJobsModule {}
