import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { openSecret, sealSecret } from "@/common/security/secret-box";
import { AppConfig } from "@/config/app-config";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderRejected } from "@/infra/providers/provider-error";
import { type GatewayKeys, STORE_GATEWAYS, type StoreGateway, StoreGatewayErrorCode, type StoreGateways } from "@/infra/providers/store-payments/store-payments.port";
import { Briefs } from "@/modules/core/brief/brief.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Notifications } from "@/modules/core/notifications/notifications.module";
import { Catalogs } from "./catalogs";
import { CommerceEvent } from "./commerce.events";
import { refused } from "./errors";
import { readKeys } from "./online-payment-rules";
import type { ConnectGatewayDto, PaymentSettingsDto } from "./online-payment.dto";

const closed = () => new AppException(ErrorCode.store_payments_closed, HttpStatus.FORBIDDEN, "Paying online is off (flag store_payments, no gateway offered, or no STORE_SECRETS_KEY)");

/** A store's gateway, ready to call: the adapter and the store's keys, opened. Never leaves the API. */
export interface LiveGateway {
  gateway: StoreGateway;
  keys: GatewayKeys;
  simulated: boolean;
}

/**
 * The gateway account a store's owner connects so its shoppers can pay online
 * (docs/features/commerce/online-payment.md). The keys are tested with the gateway, sealed with
 * STORE_SECRETS_KEY and never answered back, logged or audited. A gateway that refuses them later
 * is stopped: checkout offers cash only, and the owner is told.
 */
@Injectable()
export class GatewayAccounts {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogs: Catalogs,
    @Inject(STORE_GATEWAYS) private readonly gateways: StoreGateways,
    private readonly flags: FeatureFlags,
    private readonly notifications: Notifications,
    private readonly briefs: Briefs,
    private readonly audit: AuditLog,
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(GatewayAccounts.name);
  }

  async settings(workspaceId: string): Promise<PaymentSettingsDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    const row = await this.prisma.storeGatewayAccount.findUnique({ where: { storeId: store.id } });
    return {
      open: await this.open(),
      gateways: this.gateways.offered().map((gateway) => ({ name: gateway.name, simulated: gateway.simulated, keyFields: gateway.keyFields.map((field) => ({ ...field })) })),
      connected: row
        ? { gateway: row.gateway, simulated: row.simulated, shown: row.shown as Record<string, string>, state: row.state, connectedAt: row.connectedAt.toISOString(), checkedAt: row.checkedAt.toISOString(), stoppedAt: row.stoppedAt?.toISOString() ?? null }
        : null,
    };
  }

  /** Tests the keys with the gateway, then keeps them sealed. Connecting again replaces the account and starts it working. */
  async connect(workspaceId: string, input: ConnectGatewayDto, actorId: string): Promise<PaymentSettingsDto> {
    const store = await this.catalogs.storeOf(workspaceId);
    if (!(await this.open())) throw closed();
    const gateway = this.gateways.byName(input.gateway);
    if (!gateway) throw refused([{ field: "gateway", rule: "not_offered" }]);
    const keys = readKeys(gateway.keyFields, input.keys);
    if (!keys) throw refused([{ field: "keys", rule: "invalid" }]);
    try {
      await gateway.check(keys);
    } catch (error) {
      if (error instanceof ProviderRejected) {
        this.logger.info({ event: CommerceEvent.gatewayRefused, storeId: store.id, gateway: gateway.name }, "A gateway refused the keys a store tried to connect");
        throw new AppException(ErrorCode.store_gateway_keys_refused, HttpStatus.BAD_REQUEST, "The gateway refused the keys", [{ field: "keys", rule: "refused" }]);
      }
      throw new AppException(ErrorCode.store_gateway_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "The gateway did not answer");
    }
    const now = this.clock.now();
    const shown = Object.fromEntries(gateway.keyFields.filter((field) => !field.secret).map((field) => [field.name, keys[field.name]!]));
    const data = { gateway: gateway.name, keys: sealSecret(JSON.stringify(keys), this.secretsKey()!), shown, simulated: gateway.simulated, state: "working" as const, connectedAt: now, checkedAt: now, stoppedAt: null };
    await this.prisma.$transaction(async (tx) => {
      await tx.storeGatewayAccount.upsert({ where: { storeId: store.id }, create: { storeId: store.id, ...data }, update: data });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.storeGatewayConnected, target: { type: AuditTarget.store, id: store.id }, after: { gateway: gateway.name, simulated: gateway.simulated } }, tx);
    });
    this.logger.info({ event: CommerceEvent.gatewayConnected, storeId: store.id, gateway: gateway.name, actorId }, "A store connected its gateway");
    return this.settings(workspaceId);
  }

  /** Removes the account and its keys. Payments already started can no longer be read: unpaid ones end with their hold. */
  async disconnect(workspaceId: string, actorId: string): Promise<void> {
    const store = await this.catalogs.storeOf(workspaceId);
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.storeGatewayAccount.findUnique({ where: { storeId: store.id }, select: { gateway: true } });
      if (!row) return;
      await tx.storeGatewayAccount.delete({ where: { storeId: store.id } });
      await this.audit.record({ actor: userActor(actorId), action: AuditAction.storeGatewayDisconnected, target: { type: AuditTarget.store, id: store.id }, before: { gateway: row.gateway } }, tx);
    });
    this.logger.info({ event: CommerceEvent.gatewayDisconnected, storeId: store.id, actorId }, "A store disconnected its gateway");
  }

  /** The store's gateway when checkout may offer paying online now: the flag on, the account working and its gateway still offered. */
  async live(storeId: string): Promise<LiveGateway | null> {
    if (!(await this.flags.isEnabled("store_payments"))) return null;
    const found = await this.keysFor(storeId);
    return found && found.state === "working" ? found : null;
  }

  /** The store's gateway and keys whatever its state, for the messages and checks of payments already started. */
  async keysFor(storeId: string, gatewayName?: string): Promise<(LiveGateway & { state: "working" | "stopped" }) | null> {
    const row = await this.prisma.storeGatewayAccount.findUnique({ where: { storeId }, select: { gateway: true, keys: true, simulated: true, state: true } });
    if (!row || (gatewayName !== undefined && row.gateway !== gatewayName)) return null;
    const gateway = this.gateways.byName(row.gateway);
    const key = this.secretsKey();
    if (!gateway || !key) return null;
    const opened = openSecret(row.keys, key);
    if (opened === null) return null;
    return { gateway, keys: JSON.parse(opened) as GatewayKeys, simulated: row.simulated, state: row.state };
  }

  /** The gateway refused the store's keys while working for a shopper: online payment stops, and the owner is told once. */
  async stopIfRefused(storeId: string, error: unknown): Promise<void> {
    if (!(error instanceof ProviderRejected) || error.errorCode !== StoreGatewayErrorCode.keysRefused) return;
    const now = this.clock.now();
    const { count } = await this.prisma.storeGatewayAccount.updateMany({ where: { storeId, state: "working" }, data: { state: "stopped", stoppedAt: now } });
    if (count === 0) return;
    this.logger.warn({ event: CommerceEvent.gatewayStopped, storeId }, "A store's gateway refused its keys: online payment is off for it");
    const store = await this.prisma.store.findUnique({ where: { id: storeId }, select: { workspaceId: true, workspace: { select: { accountId: true } } } });
    if (!store) return;
    const owner = await this.prisma.accountMember.findFirst({ where: { accountId: store.workspace.accountId, role: "owner" }, select: { user: { select: { email: true, name: true, locale: true } } } });
    if (!owner) return;
    const brief = await this.briefs.get(store.workspaceId);
    const link = `${this.config.get("DASHBOARD_URL")}/w/${store.workspaceId}/products/payments`;
    await this.notifications.send({ template: "store_gateway_stopped", to: owner.user.email, locale: owner.user.locale === "ar" ? "ar" : "en", params: { name: owner.user.name, store: brief.brandName, link } }, `gateway-stopped-${storeId}-${now.getTime()}`);
  }

  private async open(): Promise<boolean> {
    return this.gateways.offered().length > 0 && this.secretsKey() !== null && (await this.flags.isEnabled("store_payments"));
  }

  private secretsKey(): Buffer | null {
    const key = this.config.get("STORE_SECRETS_KEY");
    return key ? Buffer.from(key, "base64") : null;
  }
}
