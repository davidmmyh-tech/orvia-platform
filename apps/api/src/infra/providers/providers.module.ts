import { Global, Module } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "../../config/app-config";
import { EMAIL_PROVIDER } from "./email/email-provider.port";
import { createEmailProvider } from "./email/email-provider.registry";

/**
 * The only place that wires each capability's port to its adapter (plans/04). Modules inject
 * the port's token and never import an adapter. Tests override the token with the simulator.
 */
@Global()
@Module({
  providers: [
    {
      provide: EMAIL_PROVIDER,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("EmailProvider");
        return createEmailProvider(
          {
            EMAIL_PROVIDER: config.get("EMAIL_PROVIDER"),
            EMAIL_FROM: config.get("EMAIL_FROM"),
            EMAIL_REPLY_TO: config.get("EMAIL_REPLY_TO"),
            RESEND_API_KEY: config.get("RESEND_API_KEY"),
            EMAIL_OUTBOX_DIR: config.get("EMAIL_OUTBOX_DIR"),
            EMAIL_WEBHOOK_SECRET: config.get("EMAIL_WEBHOOK_SECRET"),
          },
          logger,
        );
      },
    },
  ],
  exports: [EMAIL_PROVIDER],
})
export class ProvidersModule {}
