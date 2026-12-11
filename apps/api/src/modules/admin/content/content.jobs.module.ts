import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { LANDING_DEPLOY_QUEUE } from "./domain/landing-deploys";
import { DeployLandingProcessor } from "./jobs/deploy-landing.processor";
import { LandingDeployHook } from "./jobs/landing-deploy-hook";

/** Public surface, for tests. */
export { DeployLandingProcessor } from "./jobs/deploy-landing.processor";
export { DeployHookError, LandingDeployHook } from "./jobs/landing-deploy-hook";

/** The content module's job processors. Only the worker imports this. */
@Module({
  imports: [BullModule.registerQueue({ name: LANDING_DEPLOY_QUEUE })],
  providers: [DeployLandingProcessor, LandingDeployHook],
})
export class ContentJobsModule {}
