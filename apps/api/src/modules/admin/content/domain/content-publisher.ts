import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { ContentKey } from "@orvia/content/schemas";
import type { Cache } from "cache-manager";
import { AppException } from "../../../../common/errors/app-exception";
import { ErrorCode } from "../../../../common/errors/error-codes";
import { Prisma } from "../../../../generated/prisma/client";
import { Clock } from "../../../../infra/clock/clock";
import { PrismaService } from "../../../../infra/database/prisma.service";
import { AuditAction, AuditLog, AuditTarget, staffActor } from "../../../../infra/audit/audit.module";
import type { LandingRefreshDto } from "./landing-refresh.dto";
import { LandingRefreshes } from "./landing-refreshes";

/** Cache of GET /content/published. Cleared on every publish and rollback. */
export const PUBLISHED_CACHE_KEY = "content:published";

export type PublishInput = {
  key: ContentKey;
  /** Already validated with assertPublishable. */
  content: Prisma.InputJsonValue;
  actorId: string | null;
  /** The draft version this publish is based on; refused if the draft moved on. */
  draftVersion: number;
  /** Rollback: the version being copied. The draft is reset to it as well. */
  rolledBackFrom?: number;
};

export const draftConflict = () =>
  new AppException(ErrorCode.content_draft_conflict, HttpStatus.CONFLICT, "The draft changed since it was loaded");

/**
 * Adds a published version, with its audit event. History is never rewritten: a rollback is a new version
 * that copies an older one. Shared by publish, rollback and content:seed.
 */
@Injectable()
export class ContentPublisher {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly refreshes: LandingRefreshes,
    private readonly audit: AuditLog,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  /** Stores the new version and returns its number. Does not refresh (see afterPublish). */
  async addVersion({ key, content, actorId, draftVersion, rolledBackFrom }: PublishInput): Promise<number> {
    const now = this.clock.now();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const entry = await tx.contentEntry.findUniqueOrThrow({ where: { key } });
        const version = (entry.publishedVersion ?? 0) + 1;
        await tx.contentVersion.create({
          data: { entryKey: key, version, content, publishedAt: now, publishedById: actorId, rolledBackFrom: rolledBackFrom ?? null },
        });
        const isRollback = rolledBackFrom !== undefined;
        const { count } = await tx.contentEntry.updateMany({
          where: { key, draftVersion },
          data: isRollback
            ? {
                draft: content,
                draftVersion: draftVersion + 1,
                draftUpdatedAt: now,
                draftUpdatedById: actorId,
                publishedVersion: version,
                publishedDraftVersion: draftVersion + 1,
              }
            : { publishedVersion: version, publishedDraftVersion: draftVersion },
        });
        if (count === 0) throw draftConflict();
        await this.audit.record(
          {
            actor: staffActor(actorId),
            action: isRollback ? AuditAction.contentRolledBack : AuditAction.contentPublished,
            target: { type: AuditTarget.contentEntry, id: key },
            before: { publishedVersion: entry.publishedVersion },
            after: isRollback ? { publishedVersion: version, rolledBackFrom } : { publishedVersion: version },
          },
          tx,
        );
        return version;
      });
    } catch (error) {
      // Two publishes of one entry at once: the second one's version number is taken.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw draftConflict();
      throw error;
    }
  }

  /** After a publish or rollback: the public read shows it at once, and the landing refreshs. */
  async afterPublish(actorId: string | null, requestId?: string): Promise<LandingRefreshDto> {
    await this.cache.del(PUBLISHED_CACHE_KEY);
    return this.refreshes.request(actorId, requestId);
  }
}
