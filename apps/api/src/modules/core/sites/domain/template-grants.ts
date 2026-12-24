import { Injectable } from "@nestjs/common";
import { isPrivateTemplate, isTemplateKey } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { notPrivate } from "./errors";
import { SitesEvent } from "./sites.events";

type Db = Prisma.TransactionClient | PrismaService;

/** One account's grant of a private template, as staff see it. */
export interface TemplateGrantView {
  templateKey: string;
  accountId: string;
  requestId: string | null;
  grantedAt: Date;
  /** The account's stores that use it now. */
  storesUsing: number;
}

/**
 * Which accounts may choose a private template (docs/features/sites/custom-designs.md): data, never
 * code, so staff give it on staging and production apart and take it back without a release. Read
 * by `choosableTemplates`' callers; written by staff, each change audited.
 */
@Injectable()
export class TemplateGrants {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(TemplateGrants.name);
  }

  /** The private templates granted to an account. */
  async of(accountId: string, db: Db = this.prisma): Promise<string[]> {
    const rows = await db.templateGrant.findMany({ where: { accountId }, select: { templateKey: true } });
    return rows.map((row) => row.templateKey);
  }

  /** Every grant of an account, with how many of its stores use each. */
  async listFor(accountId: string): Promise<TemplateGrantView[]> {
    const rows = await this.prisma.templateGrant.findMany({ where: { accountId }, orderBy: { grantedAt: "desc" } });
    return Promise.all(rows.map(async (row) => ({ templateKey: row.templateKey, accountId: row.accountId, requestId: row.requestId, grantedAt: row.grantedAt, storesUsing: await this.storesUsing(row.templateKey, accountId) })));
  }

  /**
   * Lets an account choose a private template. Refused for a key that is no private template
   * (`validation_failed`, `template`: `not_private`): a public one needs no grant, and one not yet
   * released cannot be looked at. Giving one already given changes nothing.
   */
  async give(input: { templateKey: string; accountId: string; requestId: string | null; staffId: string }, tx?: Prisma.TransactionClient): Promise<void> {
    const { templateKey, accountId, requestId, staffId } = input;
    if (!isTemplateKey(templateKey) || !isPrivateTemplate(templateKey)) throw notPrivate();
    const write = async (db: Prisma.TransactionClient) => {
      const { count } = await db.templateGrant.createMany({ data: [{ templateKey, accountId, requestId, grantedById: staffId, grantedAt: this.clock.now() }], skipDuplicates: true });
      if (count === 0) return false;
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.templateGranted, target: { type: AuditTarget.template, id: templateKey }, after: { accountId, requestId } }, db);
      return true;
    };
    const given = tx ? await write(tx) : await this.prisma.$transaction(write);
    if (given) this.logger.info({ event: SitesEvent.templateGranted, templateKey, accountId, requestId, actorId: staffId }, "Private template granted");
  }

  /**
   * Takes a grant back: the account can no longer choose the template. A store that uses it keeps
   * it until it chooses another, and cannot come back to it; nothing is redrawn. Taking back one
   * that is not given changes nothing.
   */
  async revoke(input: { templateKey: string; accountId: string; staffId: string; reason: string }): Promise<void> {
    const { templateKey, accountId, staffId, reason } = input;
    const taken = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.templateGrant.deleteMany({ where: { templateKey, accountId } });
      if (count === 0) return false;
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.templateGrantRevoked, target: { type: AuditTarget.template, id: templateKey }, after: { accountId, reason } }, tx);
      return true;
    });
    if (taken) this.logger.info({ event: SitesEvent.templateGrantRevoked, templateKey, accountId, actorId: staffId }, "Private template grant taken back");
  }

  private storesUsing(templateKey: string, accountId: string): Promise<number> {
    return this.prisma.store.count({ where: { templateKey, workspace: { accountId } } });
  }
}
