import { HttpStatus, Injectable } from "@nestjs/common";
import { chatHoursSchema, DEFAULT_CHAT_HOURS, nextOpening, readChatHours, storeTimeZone, withinHours, type ChatHours } from "@orvistra/templates";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { STORE_COUNTRY } from "@/modules/core/commerce/commerce.module";
import type { SaveSupportHoursDto, SupportHoursDto } from "./support.dto";

/**
 * Support's hours (docs/features/support-chat.md), one row set by staff, in Cairo's time: outside
 * them the Help panel says when answers come and still takes the message. Same shape and checks
 * as a store's chat hours.
 */
@Injectable()
export class SupportHours {
  readonly timeZone = storeTimeZone(STORE_COUNTRY);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async hours(): Promise<ChatHours> {
    const row = await this.prisma.supportHours.findUnique({ where: { id: 1 }, select: { hours: true } });
    return row ? readChatHours(row.hours) : DEFAULT_CHAT_HOURS;
  }

  async read(): Promise<SupportHoursDto> {
    return { hours: await this.hours(), timeZone: this.timeZone };
  }

  /** Whether support answers now. */
  openNow(hours: ChatHours): boolean {
    return withinHours(hours, this.clock.now(), this.timeZone);
  }

  /** When support next answers, outside the hours; null within them or with none set. */
  opensAt(hours: ChatHours): { weekday: number; from: string } | null {
    const now = this.clock.now();
    return withinHours(hours, now, this.timeZone) ? null : nextOpening(hours, now, this.timeZone);
  }

  async save(input: SaveSupportHoursDto, staffId: string): Promise<SupportHoursDto> {
    const parsed = chatHoursSchema.safeParse(input.hours);
    if (!parsed.success) throw new AppException(ErrorCode.validation_failed, HttpStatus.BAD_REQUEST, "Validation failed", [{ field: "hours", rule: "invalid" }]);
    const before = await this.hours();
    if (JSON.stringify(before) === JSON.stringify(parsed.data)) return { hours: before, timeZone: this.timeZone };
    const now = this.clock.now();
    await this.prisma.$transaction(async (tx) => {
      await tx.supportHours.upsert({ where: { id: 1 }, create: { id: 1, hours: parsed.data, updatedAt: now, updatedById: staffId }, update: { hours: parsed.data, updatedAt: now, updatedById: staffId } });
      await this.audit.record({ actor: staffActor(staffId), action: AuditAction.supportHoursChanged, target: { type: AuditTarget.supportHours, id: "support" }, before: { hours: JSON.stringify(before) }, after: { hours: JSON.stringify(parsed.data) } }, tx);
    });
    return { hours: parsed.data, timeZone: this.timeZone };
  }
}
