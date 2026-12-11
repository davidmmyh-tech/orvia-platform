import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { REMOVE_EXPIRED_QUEUE, RemoveExpiredProcessor } from "./jobs/remove-expired.processor";

/** Public surface, for tests. */
export { REMOVE_EXPIRED_QUEUE, RemoveExpiredProcessor } from "./jobs/remove-expired.processor";

/** Customer sign-in's scheduled jobs. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: REMOVE_EXPIRED_QUEUE })],
  providers: [RemoveExpiredProcessor],
})
export class CustomerAuthJobsModule {}
