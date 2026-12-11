import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { AuditAction, AuditLog, AuditTarget } from "../../../../infra/audit/audit.module";
import { FLAG_KEYS, type FlagKey } from "./flag-registry";
import { FlagEvent } from "./flags.events";

/** How long a process trusts what it read. Other processes (API replicas, worker) see a change within this time. */
export const FLAG_CACHE_MS = 5_000;

export interface FlagState {
  key: FlagKey;
  enabled: boolean;
  /** Null until first switched. */
  updatedAt: Date | null;
  updatedById: string | null;
}

/**
 * Reads and switches feature flags. Code asks `isEnabled` at the start of new work, so turning
 * a flag off stops new work and leaves work already started alone.
 */
@Injectable()
export class FeatureFlags {
  private cache: { at: number; enabled: Map<FlagKey, boolean> } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FeatureFlags.name);
  }

  async isEnabled(key: FlagKey): Promise<boolean> {
    const now = this.clock.now().getTime();
    if (!this.cache || now - this.cache.at >= FLAG_CACHE_MS) {
      const rows = await this.prisma.featureFlag.findMany({ select: { key: true, enabled: true } });
      this.cache = { at: now, enabled: new Map(rows.map((row) => [row.key as FlagKey, row.enabled])) };
    }
    return this.cache.enabled.get(key) ?? false;
  }

  /** Every declared flag, in declaration order. */
  async list(): Promise<FlagState[]> {
    const rows = await this.prisma.featureFlag.findMany();
    const byKey = new Map(rows.map((row) => [row.key, row]));
    return FLAG_KEYS.map((key) => {
      const row = byKey.get(key);
      return { key, enabled: row?.enabled ?? false, updatedAt: row?.updatedAt ?? null, updatedById: row?.updatedById ?? null };
    });
  }

  /** Switches a flag and records it. Setting the value it already has changes nothing. */
  async set(key: FlagKey, enabled: boolean, actorId: string): Promise<FlagState> {
    const changed = await this.prisma.$transaction(async (tx) => {
      const before = (await tx.featureFlag.findUnique({ where: { key } }))?.enabled ?? false;
      if (before === enabled) return false;
      await tx.featureFlag.upsert({
        where: { key },
        create: { key, enabled, updatedAt: this.clock.now(), updatedById: actorId },
        update: { enabled, updatedAt: this.clock.now(), updatedById: actorId },
      });
      await this.audit.record(
        { actor: { type: "staff", id: actorId }, action: AuditAction.flagChanged, target: { type: AuditTarget.flag, id: key }, before: { enabled: before }, after: { enabled } },
        tx,
      );
      return true;
    });

    if (changed) {
      this.cache = null;
      this.logger.info({ event: FlagEvent.changed, actorId, flag: key, enabled }, "Feature flag changed");
    }
    return (await this.list()).find((flag) => flag.key === key)!;
  }
}
