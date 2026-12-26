import { HttpStatus, Injectable } from "@nestjs/common";
import type { BusinessContact } from "@orvistra/templates";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { Prisma } from "@/generated/prisma/client";
import { AuditAction, AuditLog, AuditTarget, userActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { BriefEvent } from "./brief.events";
import type { BusinessDetailsDto, SaveBusinessDetailsDto } from "./business-details.dto";
import { changedFields, hoursOf, NO_DETAILS, publicContact, readDetails, type StoredDetails } from "./business-details-rules";

/**
 * A reader that keeps a copy of what it draws (the store's pages): run inside the save's own
 * transaction, so what it must do about the change is written with it or not at all. It answers
 * what to do once the save is committed, which must not throw.
 */
export type DetailsSaving = (tx: Prisma.TransactionClient, workspaceId: string) => Promise<() => Promise<void>>;

const FIELDS = { phone: true, whatsapp: true, email: true, governorate: true, area: true, areaText: true, street: true, landmark: true, mapsLink: true, hours: true, showAddress: true, updatedAt: true } as const;

/**
 * A business's details (docs/features/business-details.md): its phone, WhatsApp number, email,
 * one address and hours, kept once per workspace. The one home of these values: a store's pages,
 * what the team puts on a piece, the store's order number and the brief all read them here
 * (`public`), and none keeps a copy. Who may call what is the controller's job; a value is never
 * logged or put in an audit event.
 */
@Injectable()
export class BusinessDetails {
  private readonly savingHandlers: DetailsSaving[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(BusinessDetails.name);
  }

  /** Told of a save that changes something, in its transaction: who draws the details forgets what it kept (the store's pages). */
  onSaving(handler: DetailsSaving): void {
    this.savingHandlers.push(handler);
  }

  /** Everything typed, for the people of the workspace: the address too while it is private. */
  async get(workspaceId: string): Promise<Omit<BusinessDetailsDto, "canEdit">> {
    const row = await this.prisma.businessDetails.findUnique({ where: { workspaceId }, select: FIELDS });
    const details = row ? stored(row) : NO_DETAILS;
    return {
      phone: details.phone,
      whatsapp: details.whatsapp,
      email: details.email,
      address: details.governorate && details.area && details.street ? { governorate: details.governorate, area: details.area, areaText: details.areaText, street: details.street, landmark: details.landmark, mapsLink: details.mapsLink } : null,
      hours: details.hours,
      showAddress: details.showAddress,
      updatedAt: row?.updatedAt ?? null,
    };
  }

  /**
   * What the public may know (`publicContact`): the one answer every reader uses. The address is
   * in it only while the business shows it. A workspace that never saved any has nothing.
   */
  async public(workspaceId: string): Promise<BusinessContact> {
    const row = await this.prisma.businessDetails.findUnique({ where: { workspaceId }, select: FIELDS });
    return publicContact(row ? stored(row) : null);
  }

  /** The account's export: each workspace's details as typed; a workspace that saved none is left out. */
  async exportFor(workspaceIds: string[]): Promise<Array<{ workspaceId: string } & Omit<BusinessDetailsDto, "canEdit">>> {
    const all = await Promise.all(workspaceIds.map(async (workspaceId) => ({ workspaceId, ...(await this.get(workspaceId)) })));
    return all.filter((each) => each.updatedAt !== null);
  }

  /** Replaces the details whole. Refused with `validation_failed`, each problem under its field. */
  async save(workspaceId: string, userId: string, input: SaveBusinessDetailsDto): Promise<void> {
    const read = readDetails(input);
    if ("problems" in read) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", read.problems);
    const { hours, ...value } = read.value;
    const now = this.clock.now();
    const data = { ...value, hours: hours ? (hours as Prisma.InputJsonObject) : Prisma.DbNull, updatedAt: now, updatedById: userId };
    const { changed, owed } = await this.prisma.$transaction(async (tx) => {
      const before = await tx.businessDetails.findUnique({ where: { workspaceId }, select: FIELDS });
      const fields = changedFields(before ? stored(before) : NO_DETAILS, read.value);
      if (fields.length === 0) return { changed: fields, owed: [] };
      await tx.businessDetails.upsert({ where: { workspaceId }, create: { workspaceId, ...data, createdAt: now }, update: data });
      // The names of what changed and the switch, never a number, an email or an address.
      await this.audit.record({ actor: userActor(userId), action: AuditAction.businessDetailsChanged, target: { type: AuditTarget.workspace, id: workspaceId }, before: { showAddress: before?.showAddress ?? false }, after: { showAddress: read.value.showAddress, fields: fields.join(",") } }, tx);
      const owed: Array<() => Promise<void>> = [];
      for (const handler of this.savingHandlers) owed.push(await handler(tx, workspaceId));
      return { changed: fields, owed };
    });
    if (changed.length === 0) return;
    for (const send of owed) await send();
    this.logger.info({ event: BriefEvent.detailsSaved, workspaceId, actorId: userId, fields: changed, showAddress: read.value.showAddress }, "Business details saved");
  }
}

function stored(row: Prisma.BusinessDetailsGetPayload<{ select: typeof FIELDS }>): StoredDetails {
  return { phone: row.phone, whatsapp: row.whatsapp, email: row.email, governorate: row.governorate, area: row.area, areaText: row.areaText, street: row.street, landmark: row.landmark, mapsLink: row.mapsLink, hours: hoursOf(row.hours), showAddress: row.showAddress };
}
