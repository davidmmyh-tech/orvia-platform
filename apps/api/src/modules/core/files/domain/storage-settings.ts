import { HttpStatus, Injectable } from "@nestjs/common";
import { ApiProperty } from "@nestjs/swagger";
import { IsInt, Max, Min } from "class-validator";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "@/infra/audit/audit.module";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { DEFAULT_BASE_STORAGE_MB, STORAGE_SETTING_ID } from "@/modules/core/entitlements/entitlements.module";
import { Packages } from "@/modules/core/packages/packages.module";
import { DEFAULT_MADE_FILE_KEEP_DAYS, MAX_MADE_FILE_KEEP_DAYS } from "./file-rules";
import { FilesEvent } from "./files.events";

/** The largest base storage staff can set, in MB (1 TB). */
export const MAX_BASE_STORAGE_MB = 1024 * 1024;

export class StorageSettingsDto {
  @ApiProperty({ description: "MB every account has, with or without a plan, on top of what its plan, gifts and overrides give.", example: 100 })
  baseStorageMb: number;

  @ApiProperty({ description: "Days a file the team made is kept before it is deleted, unless someone saves it. A change applies to files made after it.", example: 4 })
  madeFileKeepDays: number;

  @ApiProperty({ description: "0 when never saved: the values are the defaults.", example: 1 })
  revision: number;

  @ApiProperty({ type: String, format: "date-time", nullable: true }) updatedAt: Date | null;
}

export class SetStorageSettingsDto {
  @ApiProperty({ example: 100, minimum: 0, maximum: MAX_BASE_STORAGE_MB })
  @IsInt()
  @Min(0)
  @Max(MAX_BASE_STORAGE_MB)
  baseStorageMb: number;

  @ApiProperty({ example: 4, minimum: 1, maximum: MAX_MADE_FILE_KEEP_DAYS })
  @IsInt()
  @Min(1)
  @Max(MAX_MADE_FILE_KEEP_DAYS)
  madeFileKeepDays: number;

  @ApiProperty({ description: "The revision read; 0 when never saved. Another save in between: `conflict`.", example: 1, minimum: 0 })
  @IsInt()
  @Min(0)
  revision: number;
}

/**
 * What staff set about storage for every account (files-and-storage.md, Settings): the base
 * storage, which Entitlements adds to every account's limit, and how long a made file waits to be
 * saved. One row; with no row, the defaults in code.
 */
@Injectable()
export class StorageSettings {
  constructor(
    private readonly prisma: PrismaService,
    private readonly packages: Packages,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorageSettings.name);
  }

  async get(): Promise<StorageSettingsDto> {
    const row = await this.prisma.storageSetting.findUnique({ where: { id: STORAGE_SETTING_ID } });
    return { baseStorageMb: row?.baseStorageMb ?? DEFAULT_BASE_STORAGE_MB, madeFileKeepDays: row?.madeFileKeepDays ?? DEFAULT_MADE_FILE_KEEP_DAYS, revision: row?.revision ?? 0, updatedAt: row?.updatedAt ?? null };
  }

  async madeFileKeepDays(): Promise<number> {
    return (await this.get()).madeFileKeepDays;
  }

  async save(body: SetStorageSettingsDto, actorId: string): Promise<StorageSettingsDto> {
    const before = await this.get();
    const data = { baseStorageMb: body.baseStorageMb, madeFileKeepDays: body.madeFileKeepDays, updatedAt: this.clock.now(), updatedById: actorId };
    const saved = await this.prisma.$transaction(async (tx) => {
      const current = await tx.storageSetting.findUnique({ where: { id: STORAGE_SETTING_ID } });
      if ((current?.revision ?? 0) !== body.revision) throw new AppException(ErrorCode.conflict, HttpStatus.CONFLICT, "The storage settings changed since they were read");
      const after = current ? await tx.storageSetting.update({ where: { id: STORAGE_SETTING_ID }, data: { ...data, revision: current.revision + 1 } }) : await tx.storageSetting.create({ data: { id: STORAGE_SETTING_ID, ...data } });
      if (before.baseStorageMb !== after.baseStorageMb || before.madeFileKeepDays !== after.madeFileKeepDays) {
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: AuditAction.storageSettingsUpdated,
            target: { type: AuditTarget.storage, id: STORAGE_SETTING_ID },
            before: { baseStorageMb: before.baseStorageMb, madeFileKeepDays: before.madeFileKeepDays },
            after: { baseStorageMb: after.baseStorageMb, madeFileKeepDays: after.madeFileKeepDays },
          },
          tx,
        );
      }
      return after;
    });
    // The landing's pricing shows the base storage as the free start's (billing/free-account.md).
    if (before.baseStorageMb !== saved.baseStorageMb) await this.packages.refreshPublic(actorId);
    this.logger.info({ event: FilesEvent.settingsSaved, actorId, revision: saved.revision, baseStorageMb: saved.baseStorageMb, madeFileKeepDays: saved.madeFileKeepDays }, "Storage settings saved");
    return this.get();
  }
}
