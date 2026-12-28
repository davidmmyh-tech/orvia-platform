import { Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import type { Prisma, StaffAlert } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { EMAIL_PROVIDER, type EmailProvider } from "@/infra/providers/email/email-provider.port";
import { ProviderError } from "@/infra/providers/provider-error";
import { alertEmail } from "./alert-email";
import { AlertEvent } from "./alerts.events";

/** Every kind of alert. Adding one needs its admin text, and its email text (alert-email.ts) unless it is in `BANNER_ONLY`. */
export const STAFF_ALERT_KINDS = [
  "ai_daily_cap_reached",
  "ai_balance_low",
  "ai_balance_empty",
  "ai_balance_check_failed",
  "ai_rate_changed",
  "ai_media_price_changed",
  "ai_rates_unreadable",
  "ai_cost_above_hold",
  "ai_call_refused",
  "ai_spend_mismatch",
] as const;
export type StaffAlertKindName = (typeof STAFF_ALERT_KINDS)[number];

/** Shown in the admin's banner alone, never emailed: the owner found this email not reliable enough to act on. */
const BANNER_ONLY = ["ai_spend_mismatch"] as const satisfies readonly StaffAlertKindName[];
export type EmailedAlertKind = Exclude<StaffAlertKindName, (typeof BANNER_ONLY)[number]>;
const isEmailed = (kind: string): kind is EmailedAlertKind => !(BANNER_ONLY as readonly string[]).includes(kind);

export interface NewStaffAlert {
  kind: StaffAlertKindName;
  /** Names the one event, for example `ai_daily_cap_reached:2026-12-13`: the same key is raised once. */
  key: string;
  /** Numbers and codes only: it is stored, emailed and shown in the admin. */
  detail?: Record<string, number | string | null>;
}

/** An unsent alert email is tried again for this long, then left: the banner still shows it. */
const EMAIL_RETRY_MS = 24 * 60 * 60 * 1000;

/**
 * Alerts for staff (docs/features/staff-alerts.md): a banner in the admin until dismissed, and one
 * email to ALERT_EMAIL, except the kinds in `BANNER_ONLY`. Any module raises one; the admin alerts module lists and dismisses them.
 */
@Injectable()
export class StaffAlerts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly config: AppConfig,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StaffAlerts.name);
  }

  /** Raises the alert unless its key was raised before. Never throws: an alert must not break what raised it. */
  async raise(alert: NewStaffAlert): Promise<boolean> {
    try {
      const { count } = await this.prisma.staffAlert.createMany({
        data: [{ kind: alert.kind, key: alert.key, detail: (alert.detail ?? {}) as Prisma.InputJsonObject, raisedAt: this.clock.now() }],
        skipDuplicates: true,
      });
      if (count === 0) return false;
      this.logger.warn({ event: AlertEvent.raised, kind: alert.kind, key: alert.key, ...alert.detail }, "Staff alert raised");
      const row = await this.prisma.staffAlert.findUnique({ where: { key: alert.key } });
      if (row) await this.send(row);
      return true;
    } catch (err) {
      this.logger.error({ event: AlertEvent.emailFailed, kind: alert.kind, key: alert.key, err }, "Staff alert could not be raised");
      return false;
    }
  }

  /** Tries again the emails that did not go out (the provider was down). Called by a scheduled job. */
  async sendPending(): Promise<number> {
    if (!this.config.get("ALERT_EMAIL")) return 0;
    const since = new Date(this.clock.now().getTime() - EMAIL_RETRY_MS);
    const rows = await this.prisma.staffAlert.findMany({ where: { kind: { notIn: [...BANNER_ONLY] }, emailedAt: null, dismissedAt: null, raisedAt: { gte: since } }, orderBy: { raisedAt: "asc" }, take: 20 });
    let sent = 0;
    for (const row of rows) if (await this.send(row)) sent++;
    return sent;
  }

  private async send(row: StaffAlert): Promise<boolean> {
    const to = this.config.get("ALERT_EMAIL");
    if (!to || !isEmailed(row.kind)) return false;
    try {
      await this.email.send({ to, ...alertEmail(row.kind, (row.detail ?? {}) as Record<string, unknown>), idempotencyKey: `staff-alert:${row.key}`, template: "staff_alert" });
      await this.prisma.staffAlert.update({ where: { id: row.id }, data: { emailedAt: this.clock.now() } });
      this.logger.info({ event: AlertEvent.emailed, kind: row.kind, key: row.key }, "Staff alert emailed");
      return true;
    } catch (err) {
      // The provider's own failure is already logged by callProvider.
      this.logger.warn({ event: AlertEvent.emailFailed, kind: row.kind, key: row.key, errorCode: err instanceof ProviderError ? err.errorCode : "alert_email_error" }, "Staff alert email not sent");
      return false;
    }
  }
}
