import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { LANDING_REFRESH_QUEUE } from "./domain/landing-refreshes";
import { RefreshLandingProcessor } from "./jobs/refresh-landing.processor";
import { LandingRefreshHook } from "./jobs/landing-refresh-hook";

/** Public surface, for tests. */
export { RefreshLandingProcessor } from "./jobs/refresh-landing.processor";
export { RefreshHookError, LandingRefreshHook } from "./jobs/landing-refresh-hook";

/** The content module's job processors. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: LANDING_REFRESH_QUEUE })],
  providers: [RefreshLandingProcessor, LandingRefreshHook],
})
export class ContentJobsModule {}
