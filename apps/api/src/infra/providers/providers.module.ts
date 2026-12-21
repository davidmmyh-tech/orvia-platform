import { Global, Module } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import { TEXT_MODEL } from "./ai/text-model.port";
import { AI_ACCOUNT } from "./ai-account/ai-account.port";
import { createAiAccount } from "./ai-account/ai-account.registry";
import { createTextModel } from "./ai/text-model.registry";
import { EMAIL_PROVIDER } from "./email/email-provider.port";
import { MEDIA_MODEL } from "./media/media.port";
import { createMediaModel } from "./media/media.registry";
import { createEmailProvider } from "./email/email-provider.registry";
import { PAYMENT_ADAPTERS } from "./payments/payment-provider.port";
import { FILE_STORAGE } from "./storage/file-storage.port";
import { createFileStorage } from "./storage/file-storage.registry";
import { createPaymentAdapters } from "./payments/payment-provider.registry";
import { SOCIAL_PROVIDER } from "./social/social.port";
import { createSocialProvider } from "./social/social.registry";
import { STORE_GATEWAYS } from "./store-payments/store-payments.port";
import { createStoreGateways } from "./store-payments/store-payments.registry";
import { STORE_DOMAINS } from "./store-domains/store-domains.port";
import { createStoreDomains } from "./store-domains/store-domains.registry";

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
            SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"), SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"), EMAIL_PROVIDER_SIMULATION_ENABLED: config.get("EMAIL_PROVIDER_SIMULATION_ENABLED"),
            EMAIL_PROVIDER: config.get("EMAIL_PROVIDER"),
            EMAIL_FROM: config.get("EMAIL_FROM"),
            EMAIL_REPLY_TO: config.get("EMAIL_REPLY_TO"),
            EMAIL_PROVIDER_API_KEY: config.get("EMAIL_PROVIDER_API_KEY"),
            EMAIL_OUTBOX_DIR: config.get("EMAIL_OUTBOX_DIR"),
            EMAIL_WEBHOOK_SECRET: config.get("EMAIL_WEBHOOK_SECRET"),
          },
          logger,
        );
      },
    },
    {
      provide: PAYMENT_ADAPTERS,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("PaymentProvider");
        return createPaymentAdapters(
          {
            SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"), SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"), PAYMENTS_PROVIDER_SIMULATION_ENABLED: config.get("PAYMENTS_PROVIDER_SIMULATION_ENABLED"),
            PAYMENTS_PROVIDER: config.get("PAYMENTS_PROVIDER"),
            PAYMENTS_SIMULATOR_SECRET: config.get("PAYMENTS_SIMULATOR_SECRET"),
            PAYMENTS_PROVIDER_API_KEY: config.get("PAYMENTS_PROVIDER_API_KEY"),
            PAYMENTS_PROVIDER_WEBHOOK_SECRET: config.get("PAYMENTS_PROVIDER_WEBHOOK_SECRET"),
          },
          logger,
        );
      },
    },
    {
      provide: STORE_GATEWAYS,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("StoreGateway");
        return createStoreGateways(
          {
            SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"), SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"), STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED: config.get("STORE_PAYMENTS_PROVIDER_SIMULATION_ENABLED"),
            STORE_PAYMENTS_PROVIDERS: config.get("STORE_PAYMENTS_PROVIDERS"),
          },
          logger,
        );
      },
    },
    {
      provide: STORE_DOMAINS,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("StoreDomainProvider");
        return createStoreDomains(
          {
            SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"), SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"), STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED: config.get("STORE_DOMAINS_PROVIDER_SIMULATION_ENABLED"),
            STORE_DOMAINS_PROVIDER: config.get("STORE_DOMAINS_PROVIDER"),
            STORE_DOMAINS_PROVIDER_API_KEY: config.get("STORE_DOMAINS_PROVIDER_API_KEY"),
            STORE_DOMAINS_PROVIDER_ZONE: config.get("STORE_DOMAINS_PROVIDER_ZONE"),
            STORE_DOMAINS_TARGET: config.get("STORE_DOMAINS_TARGET"),
          },
          logger,
        );
      },
    },
    {
      provide: TEXT_MODEL,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("TextModel");
        return createTextModel(
          {
            SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"), SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"), AI_PROVIDER_SIMULATION_ENABLED: config.get("AI_PROVIDER_SIMULATION_ENABLED"),
            AI_TEXT_PROVIDER: config.get("AI_TEXT_PROVIDER"),
            AI_PROVIDER_API_KEY: config.get("AI_PROVIDER_API_KEY"),
            AI_SIMULATOR_DELAY_MS: config.get("AI_SIMULATOR_DELAY_MS"),
          },
          logger,
        );
      },
    },
    {
      provide: AI_ACCOUNT,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("AiAccount");
        return createAiAccount({ SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"), SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"), AI_PROVIDER_SIMULATION_ENABLED: config.get("AI_PROVIDER_SIMULATION_ENABLED"), AI_ACCOUNT_PROVIDER: config.get("AI_ACCOUNT_PROVIDER"), AI_PROVIDER_API_KEY: config.get("AI_PROVIDER_API_KEY") }, logger);
      },
    },
    {
      provide: MEDIA_MODEL,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("MediaModel");
        return createMediaModel({ SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"), SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"), AI_PROVIDER_SIMULATION_ENABLED: config.get("AI_PROVIDER_SIMULATION_ENABLED"), AI_MEDIA_PROVIDER: config.get("AI_MEDIA_PROVIDER"), AI_PROVIDER_API_KEY: config.get("AI_PROVIDER_API_KEY") }, logger);
      },
    },
    {
      provide: FILE_STORAGE,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("FileStorage");
        return createFileStorage(
          {
            SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"),
            SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"),
            STORAGE_PROVIDER_SIMULATION_ENABLED: config.get("STORAGE_PROVIDER_SIMULATION_ENABLED"),
            STORAGE_PROVIDER: config.get("STORAGE_PROVIDER"),
            STORAGE_LOCAL_DIR: config.get("STORAGE_LOCAL_DIR"),
          },
          logger,
        );
      },
    },
    {
      provide: SOCIAL_PROVIDER,
      inject: [AppConfig, PinoLogger],
      useFactory: (config: AppConfig, logger: PinoLogger) => {
        logger.setContext("SocialProvider");
        return createSocialProvider(
          {
            SIMULATIONS_ENABLED: config.get("SIMULATIONS_ENABLED"),
            SIMULATIONS_DELAY_MS: config.get("SIMULATIONS_DELAY_MS"),
            SOCIAL_PROVIDER_SIMULATION_ENABLED: config.get("SOCIAL_PROVIDER_SIMULATION_ENABLED"),
            SOCIAL_PROVIDER: config.get("SOCIAL_PROVIDER"),
            SOCIAL_PROVIDER_API_KEY: config.get("SOCIAL_PROVIDER_API_KEY"),
            SOCIAL_PROVIDER_WEBHOOK_SECRET: config.get("SOCIAL_PROVIDER_WEBHOOK_SECRET"),
          },
          logger,
        );
      },
    },
  ],
  exports: [EMAIL_PROVIDER, PAYMENT_ADAPTERS, STORE_GATEWAYS, STORE_DOMAINS, TEXT_MODEL, AI_ACCOUNT, MEDIA_MODEL, FILE_STORAGE, SOCIAL_PROVIDER],
})
export class ProvidersModule {}
