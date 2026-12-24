import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Payments } from "@/modules/core/billing/billing.module";
import { Files, type OpenedFile } from "@/modules/core/files/files.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { CANCELLABLE, mayAskChanges, referenceUrl, UNSENT_PICTURE_HOURS } from "./design-rules";
import { DesignUpkeep } from "./design-upkeep";
import { REQUEST_VIEW, requestView } from "./design-views";
import type { CreateDesignRequestDto, DesignReferenceInputDto, DesignReferencePictureDto, DesignRequestDto, DesignsDto, RequestDesignChangesDto } from "./designs.dto";
import { DesignsEvent } from "./designs.events";
import { changesUsed, designsClosed, fieldRefused, pictureNotFound, pictureUnsupported, requestMoved, requestNotFound, requestOpen } from "./errors";
import { FreeDesigns } from "./free-designs";

type Tx = Prisma.TransactionClient;
const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
const HOUR_MS = 60 * 60 * 1000;
/** The most of a store's requests shown at once. */
const REQUESTS_SHOWN = 20;

/**
 * A store's custom design requests as its owner and admins see them (docs/features/sites/custom-designs.md):
 * sending one with its references, following it, cancelling it before work starts, and the one round
 * of changes. Accepting, pricing and releasing are staff's (DesignReviews); paying is DesignPayments'.
 */
@Injectable()
export class DesignRequests {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: Files,
    private readonly flags: FeatureFlags,
    private readonly freeDesigns: FreeDesigns,
    private readonly payments: Payments,
    private readonly upkeep: DesignUpkeep,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DesignRequests.name);
  }

  /** The store's requests and what the account can do: a ready design the store switched to is delivered first. */
  async list(workspaceId: string, accountId: string): Promise<DesignsDto> {
    await this.upkeep.deliverIfSwitched(workspaceId);
    const [open, freeDesigns, rows] = await Promise.all([
      this.flags.isEnabled("custom_designs"),
      this.freeDesigns.left(accountId),
      this.prisma.designRequest.findMany({ where: { workspaceId }, orderBy: { createdAt: "desc" }, take: REQUESTS_SHOWN, select: REQUEST_VIEW }),
    ]);
    const adapter = this.payments.active();
    return { open, freeDesigns, paymentsOpen: adapter !== null, simulated: adapter?.simulated ?? false, requests: rows.map(requestView) };
  }

  async get(workspaceId: string, requestId: string): Promise<DesignRequestDto> {
    await this.upkeep.deliverIfSwitched(workspaceId);
    const row = await this.prisma.designRequest.findFirst({ where: { id: requestId, workspaceId }, select: REQUEST_VIEW });
    if (!row) throw requestNotFound();
    return requestView(row);
  }

  /**
   * Keeps a reference picture apart from the workspace's files until a request names it: never
   * listed nor counted, and deleted after a day if none does. Taken while requests are open, and
   * for the changes of one already sent.
   */
  async uploadPicture(workspaceId: string, bytes: Buffer): Promise<DesignReferencePictureDto> {
    const pictureId = await this.files.storeDesignReference(workspaceId, bytes, new Date(this.clock.now().getTime() + UNSENT_PICTURE_HOURS * HOUR_MS));
    if (!pictureId) throw pictureUnsupported();
    return { pictureId };
  }

  /** Sends a request. One per store until it ends; refused while the `custom_designs` flag is off. */
  async create(workspaceId: string, accountId: string, userId: string, body: CreateDesignRequestDto): Promise<DesignRequestDto> {
    if (!(await this.flags.isEnabled("custom_designs"))) throw designsClosed();
    const references = await this.checkReferences(workspaceId, body.references, "references");
    const now = this.clock.now();
    let requestId: string;
    try {
      requestId = await this.prisma.$transaction(async (tx) => {
        const made = await tx.designRequest.create({ data: { accountId, workspaceId, requestedById: userId, status: "submitted", statusSince: now, pages: body.pages, notes: body.notes.trim(), createdAt: now }, select: { id: true } });
        await this.addReferences(tx, workspaceId, made.id, 0, references);
        await this.audit.record({ actor: userActor(userId), action: AuditAction.designRequested, target: { type: AuditTarget.designRequest, id: made.id }, after: { workspaceId, accountId, references: references.length, pages: body.pages.length } }, tx);
        return made.id;
      });
    } catch (error) {
      // One open request per store, held by a partial unique index.
      if (isUniqueViolation(error)) throw requestOpen();
      throw error;
    }
    this.logger.info({ event: DesignsEvent.submitted, workspaceId, accountId, requestId, references: references.length }, "Design request sent");
    return this.get(workspaceId, requestId);
  }

  /** Cancels a request before work starts. Not while a payment of it waits on the provider's page. */
  async cancel(workspaceId: string, requestId: string, userId: string): Promise<DesignRequestDto> {
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.designRequest.findFirst({ where: { id: requestId, workspaceId }, select: { status: true, payment: { select: { status: true } } } });
      if (!row) throw requestNotFound();
      if (!CANCELLABLE.includes(row.status) || row.payment?.status === "pending") throw requestMoved();
      const { count } = await tx.designRequest.updateMany({ where: { id: requestId, status: row.status }, data: { status: "cancelled", statusSince: now, endedAt: now } });
      if (count === 0) throw requestMoved();
      await this.audit.record({ actor: userActor(userId), action: AuditAction.designCancelled, target: { type: AuditTarget.designRequest, id: requestId }, before: { status: row.status }, after: { status: "cancelled" } }, tx);
    });
    this.logger.info({ event: DesignsEvent.cancelled, workspaceId, requestId, by: "merchant" }, "Design request cancelled");
    return this.get(workspaceId, requestId);
  }

  /** The one round of changes (decided 2026-12-23): once, while the design is ready the first time. */
  async requestChanges(workspaceId: string, requestId: string, userId: string, body: RequestDesignChangesDto): Promise<DesignRequestDto> {
    const references = await this.checkReferences(workspaceId, body.references, "references");
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.designRequest.findFirst({ where: { id: requestId, workspaceId }, select: { status: true, changesAt: true } });
      if (!row) throw requestNotFound();
      if (row.changesAt) throw changesUsed();
      if (!mayAskChanges(row.status, row.changesAt)) throw requestMoved();
      const { count } = await tx.designRequest.updateMany({ where: { id: requestId, status: "ready", changesAt: null }, data: { status: "changes_requested", statusSince: now, changes: body.changes.trim(), changesAt: now } });
      if (count === 0) throw requestMoved();
      await this.addReferences(tx, workspaceId, requestId, 1, references);
      await this.audit.record({ actor: userActor(userId), action: AuditAction.designChangesAsked, target: { type: AuditTarget.designRequest, id: requestId }, after: { references: references.length } }, tx);
    });
    this.logger.info({ event: DesignsEvent.changesAsked, workspaceId, requestId, references: references.length }, "Design changes asked for");
    return this.get(workspaceId, requestId);
  }

  /** A picture of one of the store's requests, or its thumbnail. */
  async picture(workspaceId: string, requestId: string, fileId: string, thumbnail: boolean): Promise<OpenedFile> {
    const found = await this.prisma.designReference.count({ where: { requestId, request: { workspaceId }, picture: { id: fileId } } });
    if (!found) throw pictureNotFound();
    return this.files.open(workspaceId, fileId, thumbnail ? "thumbnail" : undefined);
  }

  /**
   * The references as they will be stored: a link that is an address, a picture this workspace
   * uploaded and no request took, at least one of the two, and no picture twice. Each refusal names
   * its reference (`references[2].url`).
   */
  private async checkReferences(workspaceId: string, input: readonly DesignReferenceInputDto[], path: string): Promise<Array<{ url: string | null; note: string; pictureId: string | null }>> {
    const pictureIds = input.flatMap((ref) => (ref.pictureId ? [ref.pictureId] : []));
    if (new Set(pictureIds).size !== pictureIds.length) throw fieldRefused(path, "picture_twice");
    const unsent = pictureIds.length ? await this.files.unsentDesignReferences(workspaceId, pictureIds) : new Set<string>();
    return input.map((ref, index) => {
      const url = referenceUrl(ref.url);
      if (ref.url?.trim() && !url) throw fieldRefused(`${path}[${String(index)}].url`, "invalid");
      if (!url && !ref.pictureId) throw fieldRefused(`${path}[${String(index)}]`, "link_or_picture");
      if (ref.pictureId && !unsent.has(ref.pictureId)) throw fieldRefused(`${path}[${String(index)}].pictureId`, "not_found");
      return { url, note: ref.note.trim(), pictureId: ref.pictureId ?? null };
    });
  }

  private async addReferences(tx: Tx, workspaceId: string, requestId: string, round: number, references: ReadonlyArray<{ url: string | null; note: string; pictureId: string | null }>): Promise<void> {
    for (const [position, ref] of references.entries()) {
      const made = await tx.designReference.create({ data: { requestId, round, position, url: ref.url, note: ref.note }, select: { id: true } });
      if (ref.pictureId) await this.files.attachDesignReference(tx, workspaceId, ref.pictureId, made.id);
    }
  }
}
