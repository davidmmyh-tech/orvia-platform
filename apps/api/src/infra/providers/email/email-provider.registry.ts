import type { Env } from "@/config/env";
import type { ProviderLog } from "../call-provider";
import { assertSimulationsEnabled } from "../simulations";
import { ResendEmailProvider } from "./adapters/resend.adapter";
import { SimulatedEmailProvider } from "./adapters/simulated-email.adapter";
import type { EmailProvider } from "./email-provider.port";

export type EmailConfig = Pick<Env, "SIMULATIONS_ENABLED" | "EMAIL_PROVIDER_SIMULATION_ENABLED" | "EMAIL_PROVIDER" | "EMAIL_FROM" | "EMAIL_REPLY_TO" | "EMAIL_STORES_FROM" | "EMAIL_PROVIDER_API_KEY" | "EMAIL_OUTBOX_DIR" | "EMAIL_WEBHOOK_SECRET"> & { SIMULATIONS_DELAY_MS?: number };

/** Picks the email adapter from config. The env schema has already checked the keys it needs. */
export function createEmailProvider(config: EmailConfig, log: ProviderLog): EmailProvider {
  const webhookSecret = config.EMAIL_WEBHOOK_SECRET;
  switch (config.EMAIL_PROVIDER) {
    case "resend":
      if (!config.EMAIL_PROVIDER_API_KEY?.startsWith("re_")) throw new Error("EMAIL_PROVIDER=resend needs EMAIL_PROVIDER_API_KEY to start with re_");
      return new ResendEmailProvider({ apiKey: config.EMAIL_PROVIDER_API_KEY!, from: config.EMAIL_FROM!, replyTo: config.EMAIL_REPLY_TO, storesFrom: config.EMAIL_STORES_FROM, webhookSecret, log });
    case "simulated":
      assertSimulationsEnabled(config, "EMAIL_PROVIDER_SIMULATION_ENABLED", "email");
      return new SimulatedEmailProvider({ log, callDelayMs: config.SIMULATIONS_DELAY_MS, outboxDir: config.EMAIL_OUTBOX_DIR, webhookSecret });
  }
}
