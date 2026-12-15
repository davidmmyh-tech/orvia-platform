import { HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { AccountRecoveryRequest, Prisma } from "@/generated/prisma/client";
import { PrismaService } from "@/infra/database/prisma.service";
import { AccountRecoveries, answersOf, approvableAt, RECOVERY_QUESTIONS } from "@/modules/core/recovery/recovery.module";
import { CustomerAccounts } from "./customer-accounts";
import type { RecoveryRequestDto, RecoveryRequestPageDto, RecoveryRequestQueryDto, RecoveryRequestSummaryDto } from "./recovery-request.dto";

const PAGE = 25;
const iso = (date: Date | null) => (date ? date.toISOString() : null);

const summary = (row: AccountRecoveryRequest): RecoveryRequestSummaryDto => ({
  id: row.id,
  status: row.status,
  name: row.name,
  newEmail: row.newEmail,
  oldEmail: row.oldEmail,
  requestedAt: row.requestedAt.toISOString(),
  confirmedAt: iso(row.confirmedAt),
  accountId: row.accountId,
  approvableAt: row.status === "linked" && row.linkedAt ? approvableAt(row.linkedAt).toISOString() : null,
});

function decodeCursor(cursor: string): { at: Date; id: string } {
  const [at, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const date = new Date(at ?? "");
  if (!id || Number.isNaN(date.getTime())) throw new AppException(ErrorCode.bad_request, HttpStatus.BAD_REQUEST, "Invalid cursor");
  return { at: date, id };
}

/**
 * Lost owner recovery as staff read it (admin-views-bounces-and-recovery.md): the list, and one
 * request beside the linked account's details. Linking, approving and rejecting are AccountRecoveries'.
 */
@Injectable()
export class RecoveryRequests {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recoveries: AccountRecoveries,
    private readonly accounts: CustomerAccounts,
  ) {}

  /** Oldest first, 25 a page; without a status, the ones still open. */
  async page(query: RecoveryRequestQueryDto): Promise<RecoveryRequestPageDto> {
    await this.recoveries.expireStale();
    const filters: Prisma.AccountRecoveryRequestWhereInput[] = [query.status ? { status: query.status } : { status: { in: ["waiting", "linked"] } }];
    if (query.cursor) {
      const after = decodeCursor(query.cursor);
      filters.push({ OR: [{ requestedAt: { gt: after.at } }, { requestedAt: after.at, id: { gt: after.id } }] });
    }
    const rows = await this.prisma.accountRecoveryRequest.findMany({ where: { AND: filters }, orderBy: [{ requestedAt: "asc" }, { id: "asc" }], take: PAGE + 1 });
    const page = rows.slice(0, PAGE);
    const last = page.at(-1);
    return { items: page.map(summary), nextCursor: rows.length > PAGE && last ? Buffer.from(`${last.requestedAt.toISOString()}|${last.id}`).toString("base64url") : null };
  }

  async detail(requestId: string): Promise<RecoveryRequestDto> {
    await this.recoveries.expireStale();
    const row = await this.prisma.accountRecoveryRequest.findUnique({ where: { id: requestId } });
    if (!row) throw new NotFoundException("Recovery request not found");
    const staffIds = [row.linkedById, row.decidedById].filter((id): id is string => !!id);
    const staff = new Map((await this.prisma.staffUser.findMany({ where: { id: { in: staffIds } }, select: { id: true, displayName: true } })).map((s) => [s.id, s.displayName]));
    const account = row.accountId ? await this.accounts.detail(row.accountId).catch(() => null) : null;
    const answers = answersOf(row.answers);
    return {
      ...summary(row),
      locale: row.locale,
      answers: RECOVERY_QUESTIONS.map((question) => ({ question, answer: answers[question] })),
      linkedAt: iso(row.linkedAt),
      linkedBy: row.linkedById ? (staff.get(row.linkedById) ?? null) : null,
      linkedAutomatically: !!row.linkedAt && !row.linkedById,
      decidedAt: iso(row.decidedAt),
      decidedBy: row.decidedById ? (staff.get(row.decidedById) ?? null) : null,
      rejection: row.rejection,
      staffNote: row.staffNote,
      linkedThisWeek: row.accountId ? await this.recoveries.linkedThisWeek(row.accountId) : 0,
      account,
    };
  }
}
