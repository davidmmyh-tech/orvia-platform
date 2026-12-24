import { Injectable } from "@nestjs/common";
import { CURRENCY } from "@orvistra/content";
import { isPrivateTemplate, isTemplateKey, type TemplateKey, templates } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import type { DesignRequestStatus } from "@/generated/prisma/enums";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { BillingMail } from "@/modules/core/billing/billing.module";
import { Files, type OpenedFile } from "@/modules/core/files/files.module";
import { TemplateGrants } from "@/modules/core/sites/sites.module";
import { acceptedStatus, OPEN, RELEASABLE, REVIEWABLE } from "./design-rules";
import { REQUEST_VIEW, requestView, stuckNow } from "./design-views";
import type { AcceptDesignDto, DesignSettingsDto, SetDesignPriceDto, StaffDesignRequestDto, StaffDesignRequestsDto, TemplateGrantsDto } from "./designs.dto";
import { DesignsEvent } from "./designs.events";
import { fieldRefused, pictureNotFound, requestMoved, requestNotFound, revisionStale } from "./errors";
import { FreeDesigns } from "./free-designs";

/** The one row of settings. */
const SETTING_ID = 1;
const ROWS_SHOWN = 100;
const STATUSES: DesignRequestStatus[] = [...OPEN, "delivered", "declined", "cancelled"];

/** Every private template released: what staff can grant. */
export const privateTemplates = (): string[] => (Object.keys(templates) as TemplateKey[]).filter(isPrivateTemplate);

/**
 * Custom design requests as staff work them (docs/features/sites/custom-designs.md): the list with
 * its numbers, review, accepting at a price (or with a free design), declining, releasing the design
 * with its grant, and the default price. Every change is audited; each step that waits on the owner
 * emails them.
 */
@Injectable()
export class DesignReviews {
  constructor(
    private readonly prisma: PrismaService,
    private readonly freeDesigns: FreeDesigns,
    private readonly grants: TemplateGrants,
    private readonly files: Files,
    private readonly mail: BillingMail,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DesignReviews.name);
  }

  /** The requests in one status, or all that have not ended, oldest in their status first; with every status's count. */
  async list(status?: DesignRequestStatus): Promise<StaffDesignRequestsDto> {
    const now = this.clock.now();
    const [rows, all] = await Promise.all([
      this.prisma.designRequest.findMany({
        where: { status: status ? status : { in: [...OPEN] } },
        orderBy: { statusSince: "asc" },
        take: ROWS_SHOWN,
        select: { id: true, status: true, statusSince: true, createdAt: true, paidWith: true, price: true, account: { select: { members: { where: { role: "owner" }, take: 1, select: { user: { select: { name: true } } } } } }, workspace: { select: { name: true } } },
      }),
      this.prisma.designRequest.findMany({ select: { status: true, statusSince: true } }),
    ]);
    return {
      requests: rows.map((row) => ({ id: row.id, status: row.status, statusSince: row.statusSince.toISOString(), createdAt: row.createdAt.toISOString(), ownerName: row.account.members[0]?.user.name ?? null, workspaceName: row.workspace.name, paidWith: row.paidWith, price: row.paidWith === "free" ? null : row.price, stuck: stuckNow(row, now) })),
      counts: STATUSES.map((s) => {
        const of = all.filter((row) => row.status === s);
        return { status: s, count: of.length, stuck: of.filter((row) => stuckNow(row, now)).length };
      }),
    };
  }

  async get(requestId: string): Promise<StaffDesignRequestDto> {
    const row = await this.prisma.designRequest.findUnique({
      where: { id: requestId },
      select: { ...REQUEST_VIEW, accountId: true, workspaceId: true, priceReason: true, account: { select: { members: { where: { role: "owner" }, take: 1, select: { user: { select: { name: true } } } } } }, workspace: { select: { name: true, store: { select: { slug: true } } } }, requestedBy: { select: { name: true } } },
    });
    if (!row) throw requestNotFound();
    return {
      ...requestView(row),
      // Staff see the price even when a free design paid for it: none was charged.
      price: row.price,
      accountId: row.accountId,
      ownerName: row.account.members[0]?.user.name ?? null,
      workspaceId: row.workspaceId,
      workspaceName: row.workspace.name,
      storeSlug: row.workspace.store?.slug ?? null,
      requestedByName: row.requestedBy?.name ?? null,
      priceReason: row.priceReason,
      freeDesignsLeft: await this.freeDesigns.left(row.accountId),
      stuck: stuckNow(row, this.clock.now()),
      canReview: row.status === "submitted",
      canAccept: REVIEWABLE.includes(row.status),
      canDecline: REVIEWABLE.includes(row.status),
      canRelease: RELEASABLE.includes(row.status),
    };
  }

  /** Takes a sent request into review, so the merchant sees someone has it. */
  async review(requestId: string, staffId: string): Promise<StaffDesignRequestDto> {
    await this.move(requestId, ["submitted"], "in_review", staffId, AuditAction.designReviewing, {});
    this.logger.info({ event: DesignsEvent.reviewing, requestId, actorId: staffId }, "Design request in review");
    return this.get(requestId);
  }

  /**
   * Accepts a request. With a free design left it goes to work at once and nothing is charged;
   * otherwise it waits 7 days for payment at the default price or the one typed (a different one
   * needs a reason). With neither a default nor a typed price it is refused (`price`: `required`).
   */
  async accept(requestId: string, staffId: string, body: AcceptDesignDto): Promise<StaffDesignRequestDto> {
    const setting = await this.prisma.designSetting.findUnique({ where: { id: SETTING_ID } });
    const price = body.price ?? setting?.price ?? null;
    if (price === null) throw fieldRefused("price", "required");
    const custom = body.price !== undefined && body.price !== setting?.price;
    if (custom && !body.reason?.trim()) throw fieldRefused("reason", "required");
    const now = this.clock.now();
    const accepted = await this.prisma.$transaction(async (tx) => {
      const row = await tx.designRequest.findUnique({ where: { id: requestId }, select: { accountId: true, workspaceId: true, status: true } });
      if (!row) throw requestNotFound();
      if (!REVIEWABLE.includes(row.status)) throw requestMoved();
      // The account's row is locked, so two requests accepted at once cannot spend one free design twice.
      await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${row.accountId}::uuid FOR UPDATE`;
      const free = (await this.freeDesigns.left(row.accountId, tx)) > 0;
      const status = acceptedStatus(free);
      const { count } = await tx.designRequest.updateMany({
        where: { id: requestId, status: row.status },
        data: { status, statusSince: now, acceptedAt: now, price, priceReason: custom ? body.reason!.trim() : null, paidWith: free ? "free" : "payment" },
      });
      if (count === 0) throw requestMoved();
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.designAccepted, target: { type: AuditTarget.designRequest, id: requestId }, before: { status: row.status }, after: { status, price, free, customPrice: custom } }, tx);
      return { ...row, free };
    });
    this.logger.info({ event: DesignsEvent.accepted, requestId, accountId: accepted.accountId, free: accepted.free, price, actorId: staffId }, "Design request accepted");
    await this.mail.toOwner(accepted.accountId, `design-accepted-${requestId}`, (owner) => ({
      template: "design_accepted",
      to: owner.email,
      locale: owner.locale,
      params: { name: owner.name, amount: accepted.free ? null : price, currency: CURRENCY, link: this.mail.links.designRequest(accepted.workspaceId, requestId) },
    }));
    return this.get(requestId);
  }

  /** Declines a request with staff's words, shown to the merchant as written. Nothing was charged. */
  async decline(requestId: string, staffId: string, reason: string): Promise<StaffDesignRequestDto> {
    const words = reason.trim();
    const row = await this.move(requestId, REVIEWABLE, "declined", staffId, AuditAction.designDeclined, { declineReason: words });
    this.logger.info({ event: DesignsEvent.declined, requestId, actorId: staffId }, "Design request declined");
    await this.mail.toOwner(row.accountId, `design-declined-${requestId}`, (owner) => ({ template: "design_declined", to: owner.email, locale: owner.locale, params: { name: owner.name, reason: words, link: this.mail.links.designRequest(row.workspaceId, requestId) } }));
    return this.get(requestId);
  }

  /**
   * Releases the design: the private template made for it is granted to the account and the
   * request is ready, first or after the changes. The template must be in this release
   * (`templateKey`: `not_private` otherwise).
   */
  async release(requestId: string, staffId: string, templateKey: string): Promise<StaffDesignRequestDto> {
    if (!isTemplateKey(templateKey) || !isPrivateTemplate(templateKey)) throw fieldRefused("templateKey", "not_private");
    const now = this.clock.now();
    const row = await this.prisma.$transaction(async (tx) => {
      const found = await tx.designRequest.findUnique({ where: { id: requestId }, select: { accountId: true, workspaceId: true, status: true } });
      if (!found) throw requestNotFound();
      if (!RELEASABLE.includes(found.status)) throw requestMoved();
      await this.grants.give({ templateKey, accountId: found.accountId, requestId, staffId }, tx);
      const { count } = await tx.designRequest.updateMany({ where: { id: requestId, status: found.status }, data: { status: "ready", statusSince: now, readyAt: now, templateKey } });
      if (count === 0) throw requestMoved();
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.designReady, target: { type: AuditTarget.designRequest, id: requestId }, before: { status: found.status }, after: { status: "ready", templateKey } }, tx);
      return found;
    });
    this.logger.info({ event: DesignsEvent.ready, requestId, templateKey, actorId: staffId }, "Design released");
    await this.mail.toOwner(row.accountId, `design-ready-${requestId}-${String(now.getTime())}`, (owner) => ({ template: "design_ready", to: owner.email, locale: owner.locale, params: { name: owner.name, link: this.mail.links.designRequest(row.workspaceId, requestId) } }));
    return this.get(requestId);
  }

  /** A reference picture of any request, or its thumbnail. */
  async picture(requestId: string, fileId: string, thumbnail: boolean): Promise<OpenedFile> {
    const ref = await this.prisma.designReference.findFirst({ where: { requestId, picture: { id: fileId } }, select: { request: { select: { workspaceId: true } } } });
    if (!ref) throw pictureNotFound();
    return this.files.open(ref.request.workspaceId, fileId, thumbnail ? "thumbnail" : undefined);
  }

  async settings(): Promise<DesignSettingsDto> {
    const row = await this.prisma.designSetting.findUnique({ where: { id: SETTING_ID } });
    return { price: row?.price ?? null, revision: row?.revision ?? 0, privateTemplates: privateTemplates() };
  }

  /** Sets the default price. The revision read must be the current one (`conflict` otherwise). */
  async setPrice(staffId: string, body: SetDesignPriceDto): Promise<DesignSettingsDto> {
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.designSetting.findUnique({ where: { id: SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw revisionStale();
      await tx.designSetting.upsert({
        where: { id: SETTING_ID },
        create: { id: SETTING_ID, price: body.price, revision: 1, updatedAt: now, updatedById: staffId },
        update: { price: body.price, revision: { increment: 1 }, updatedAt: now, updatedById: staffId },
      });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.designPriceSet, target: { type: AuditTarget.designSettings, id: "designs" }, before: { price: current?.price ?? null }, after: { price: body.price } }, tx);
    });
    this.logger.info({ event: DesignsEvent.priceSet, price: body.price, actorId: staffId }, "Design price set");
    return this.settings();
  }

  /** An account's grants, with what can be granted. */
  async grantsOf(accountId: string): Promise<TemplateGrantsDto> {
    const rows = await this.grants.listFor(accountId);
    return { grants: rows.map((row) => ({ templateKey: row.templateKey, requestId: row.requestId, grantedAt: row.grantedAt.toISOString(), storesUsing: row.storesUsing })), privateTemplates: privateTemplates() };
  }

  /** Moves a request from one of `from` to `to`, audited under `action`. */
  private async move(requestId: string, from: readonly DesignRequestStatus[], to: DesignRequestStatus, staffId: string, action: AuditAction, data: { declineReason?: string }): Promise<{ accountId: string; workspaceId: string }> {
    const now = this.clock.now();
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.designRequest.findUnique({ where: { id: requestId }, select: { accountId: true, workspaceId: true, status: true } });
      if (!row) throw requestNotFound();
      if (!from.includes(row.status)) throw requestMoved();
      const ended = to === "declined" || to === "cancelled" || to === "delivered";
      const { count } = await tx.designRequest.updateMany({ where: { id: requestId, status: row.status }, data: { status: to, statusSince: now, ...(ended ? { endedAt: now } : {}), ...data } });
      if (count === 0) throw requestMoved();
      await this.audit.record({ actor: staffActor(staffId), action, target: { type: AuditTarget.designRequest, id: requestId }, before: { status: row.status }, after: { status: to } }, tx);
      return { accountId: row.accountId, workspaceId: row.workspaceId };
    });
  }
}
