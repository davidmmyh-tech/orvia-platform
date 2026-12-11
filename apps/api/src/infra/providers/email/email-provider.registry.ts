import type { Env } from "../../../config/env";
import type { ProviderLog } from "../call-provider";
import { ResendEmailProvider } from "./adapters/resend.adapter";
import { SimulatedEmailProvider } from "./adapters/simulated-email.adapter";
import type { EmailProvider } from "./email-provider.port";

export type EmailConfig = Pick<Env, "EMAIL_PROVIDER" | "EMAIL_FROM" | "EMAIL_REPLY_TO" | "RESEND_API_KEY" | "EMAIL_OUTBOX_DIR">;

/** Picks the email adapter from config. The env schema has already checked the keys it needs. */
export function createEmailProvider(config: EmailConfig, log: ProviderLog): EmailProvider {
  switch (config.EMAIL_PROVIDER) {
    case "resend":
      return new ResendEmailProvider({ apiKey: config.RESEND_API_KEY!, from: config.EMAIL_FROM!, replyTo: config.EMAIL_REPLY_TO, log });
    case "simulated":
      return new SimulatedEmailProvider({ log, outboxDir: config.EMAIL_OUTBOX_DIR });
  }
}
