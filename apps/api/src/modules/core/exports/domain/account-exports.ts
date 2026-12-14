import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { InjectQueue } from "@nestjs/bullmq";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { currentRequestId } from "@/common/responses/request-id.middleware";
import { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProviderError } from "@/infra/providers/provider-error";
import { FILE_STORAGE, type FileStorage, StorageErrorCode } from "@/infra/providers/storage/file-storage.port";
import type { JobData } from "@/infra/queue/queue.module";
import { type AccountExportDto, toExport } from "./exports.dto";
import { ExportsEvent } from "./exports.events";

/** Builds one export's ZIP (jobs/build-export.processor.ts). */
export const EXPORT_QUEUE = "exports.build";
export type BuildExportJob = JobData<{ exportId: string }>;

/** A ready export can be downloaded this long; then it is deleted. */
export const EXPORT_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/** Where an export's ZIP is kept: ids only. */
export const exportKeyOf = (accountId: string, exportId: string) => `exports/${accountId}/${exportId}.zip`;

const notFound = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No export of this account can be downloaded with this id");
const storageDown = () => new AppException(ErrorCode.storage_unavailable, HttpStatus.SERVICE_UNAVAILABLE, "File storage could not be reached");

const ROW = { id: true, status: true, createdAt: true, expiresAt: true, sizeBytes: true } as const;

export interface OpenedExport {
  stream: Readable;
  sizeBytes: number;
  /** The day it was made, for the file's name. */
  createdAt: Date;
}

/**
 * Asking for an account's export and downloading it (deleting-accounts-and-users.md, Export).
 * The ZIP is built by the worker (export-builder.ts). An account has one export at a time:
 * asking again while one is being prepared answers that one; asking after replaces the last.
 */
@Injectable()
export class AccountExports {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @InjectQueue(EXPORT_QUEUE) private readonly queue: Queue<BuildExportJob>,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AccountExports.name);
  }

  async request(accountId: string, userId: string): Promise<AccountExportDto> {
    const inProgress = () => this.prisma.accountExport.findFirst({ where: { accountId, status: { in: ["queued", "building"] } }, select: ROW });
    const waiting = await inProgress();
    if (waiting) return toExport(waiting);
    const id = randomUUID();
    try {
      const [, created] = await this.prisma.$transaction([
        // The exports before it go, and their ZIPs with them (the database queues each blob).
        this.prisma.accountExport.deleteMany({ where: { accountId } }),
        this.prisma.accountExport.create({
          data: { id, accountId, requestedById: userId, status: "queued", storageKey: exportKeyOf(accountId, id), createdAt: this.clock.now() },
          select: ROW,
        }),
      ]);
      await this.queue.add("build", { exportId: id, requestId: currentRequestId() }, { jobId: id });
      this.logger.info({ event: ExportsEvent.requested, accountId, userId, exportId: id }, "Account export requested");
      return toExport(created);
    } catch (error) {
      // Two requests at once: the database lets one in (one export in progress per account).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const other = await inProgress();
        if (other) return toExport(other);
      }
      throw error;
    }
  }

  /** The account's newest export. One that has expired reads as none, whether or not it was deleted yet. */
  async latest(accountId: string): Promise<AccountExportDto | null> {
    const row = await this.prisma.accountExport.findFirst({ where: { accountId }, orderBy: { createdAt: "desc" }, select: ROW });
    if (!row || this.expired(row)) return null;
    return toExport(row);
  }

  async open(accountId: string, exportId: string, userId: string): Promise<OpenedExport> {
    const row = await this.prisma.accountExport.findFirst({ where: { id: exportId, accountId, status: "ready" }, select: { ...ROW, storageKey: true } });
    if (!row || this.expired(row)) throw notFound();
    try {
      const blob = await this.storage.get(row.storageKey);
      this.logger.info({ event: ExportsEvent.downloaded, accountId, userId, exportId, bytes: blob.sizeBytes }, "Account export downloaded");
      return { stream: blob.stream, sizeBytes: blob.sizeBytes, createdAt: row.createdAt };
    } catch (error) {
      if (error instanceof ProviderError && error.errorCode === StorageErrorCode.notFound) throw notFound();
      throw storageDown();
    }
  }

  private expired(row: { status: string; expiresAt: Date | null }): boolean {
    return row.status === "ready" && row.expiresAt !== null && row.expiresAt.getTime() <= this.clock.now().getTime();
  }
}
