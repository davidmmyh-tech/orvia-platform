import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import { type ContentKey, contentKeys } from "@orvistra/content/schemas";
import type { Cache } from "cache-manager";
import { PinoLogger } from "nestjs-pino";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { Prisma } from "@/generated/prisma/client";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { ContentEntryDto, ContentEntrySummaryDto, ContentVersionDto, entryInclude, PublishedContentDto, toEntry, toEntrySummary } from "./content-entry.dto";
import { ContentPublisher, draftConflict, PUBLISHED_CACHE_KEY } from "./content-publisher";
import { assertPublishable, parseContent } from "./content-validation";
import { ContentEvent } from "./content.events";
import type { PublishResultDto } from "./publish-result.dto";

/** The published versions of an entry that staff see. */
export const HISTORY_LIMIT = 50;
/** How long the public answer is cached; a publish clears it sooner. */
const PUBLISHED_CACHE_TTL_MS = 60_000;

const notSeeded = () => new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Content entry not seeded");

/**
 * The CMS entries (docs/features/landing-cms.md): reading them, saving a draft, publishing it,
 * publishing an older version again, and what the landing reads. Who may call what is the
 * controllers' job.
 */
@Injectable()
export class ContentEntries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: ContentPublisher,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ContentEntries.name);
  }

  /** Every seeded entry, in the fixed order of the content keys. */
  async list(): Promise<ContentEntrySummaryDto[]> {
    // Only the entries that still exist: the home page's words left the CMS (2026-12-20); their old rows stay stored.
    const entries = await this.prisma.contentEntry.findMany({ where: { key: { in: contentKeys } }, include: entryInclude });
    return entries.map(toEntrySummary).sort((a, b) => contentKeys.indexOf(a.key) - contentKeys.indexOf(b.key));
  }

  async get(key: ContentKey): Promise<ContentEntryDto> {
    const entry = await this.prisma.contentEntry.findUnique({ where: { key }, include: entryInclude });
    if (!entry) throw notSeeded();
    return toEntry(entry);
  }

  /** An entry's published versions, newest first, the latest `HISTORY_LIMIT`. */
  async versions(key: ContentKey): Promise<ContentVersionDto[]> {
    const entry = await this.prisma.contentEntry.findUnique({
      where: { key },
      select: {
        publishedVersion: true,
        versions: {
          orderBy: { version: "desc" },
          take: HISTORY_LIMIT,
          select: { version: true, publishedAt: true, rolledBackFrom: true, publishedBy: { select: { displayName: true } } },
        },
      },
    });
    if (!entry) throw notSeeded();
    return entry.versions.map((version) => ({
      version: version.version,
      publishedAt: version.publishedAt.toISOString(),
      publishedByName: version.publishedBy?.displayName ?? null,
      rolledBackFrom: version.rolledBackFrom,
      live: version.version === entry.publishedVersion,
    }));
  }

  /** Saves the draft over the version the editor loaded; refused when someone saved since. */
  async saveDraft(key: ContentKey, input: { baseVersion: number; content: Record<string, unknown> }, actorId: string): Promise<ContentEntryDto> {
    const content = parseContent(key, input.content) as Prisma.InputJsonValue;
    const { count } = await this.prisma.contentEntry.updateMany({
      where: { key, draftVersion: input.baseVersion },
      data: { draft: content, draftVersion: { increment: 1 }, draftUpdatedAt: this.clock.now(), draftUpdatedById: actorId },
    });
    if (count === 0) {
      const exists = await this.prisma.contentEntry.count({ where: { key } });
      if (!exists) throw notSeeded();
      throw draftConflict();
    }
    const entry = await this.prisma.contentEntry.findUniqueOrThrow({ where: { key }, include: entryInclude });
    this.logger.info({ event: ContentEvent.saved, actorId, entryKey: key, draftVersion: entry.draftVersion }, "Content draft saved");
    return toEntry(entry);
  }

  /** Stores the draft as a new published version and queues a landing refresh. */
  async publish(key: ContentKey, draftVersion: number, actorId: string, requestId: string): Promise<PublishResultDto> {
    const entry = await this.prisma.contentEntry.findUnique({ where: { key } });
    if (!entry) throw notSeeded();
    if (entry.draftVersion !== draftVersion) throw draftConflict();
    if (entry.publishedDraftVersion === entry.draftVersion) throw new AppException(ErrorCode.content_no_changes, HttpStatus.CONFLICT, "Draft is already published");

    const content = assertPublishable(key, entry.draft) as Prisma.InputJsonValue;
    const version = await this.publisher.addVersion({ key, content, actorId, draftVersion });
    this.logger.info({ event: ContentEvent.published, actorId, entryKey: key, version }, "Content published");
    return this.published(key, actorId, requestId);
  }

  /** Publishes a copy of an older version as a new one, and resets the draft to it. */
  async rollback(key: ContentKey, version: number, actorId: string, requestId: string): Promise<PublishResultDto> {
    const entry = await this.prisma.contentEntry.findUnique({ where: { key } });
    const target = entry ? await this.prisma.contentVersion.findUnique({ where: { entryKey_version: { entryKey: key, version } } }) : null;
    if (!entry || !target) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Content version not found");
    if (version === entry.publishedVersion) throw new AppException(ErrorCode.content_no_changes, HttpStatus.CONFLICT, "Version is already live");

    // The schema may have changed since that version was published.
    const content = assertPublishable(key, target.content) as Prisma.InputJsonValue;
    const newVersion = await this.publisher.addVersion({ key, content, actorId, draftVersion: entry.draftVersion, rolledBackFrom: version });
    this.logger.info({ event: ContentEvent.rolledBack, actorId, entryKey: key, version: newVersion, rolledBackFrom: version }, "Content rolled back");
    return this.published(key, actorId, requestId);
  }

  /** What the landing reads: the latest published version of every entry. Cached for a minute. */
  async publishedContent(): Promise<PublishedContentDto> {
    const cached = await this.cache.get<PublishedContentDto>(PUBLISHED_CACHE_KEY);
    if (cached) return cached;

    const entries = await this.prisma.contentEntry.findMany({
      where: { publishedVersion: { not: null } },
      select: { key: true, publishedVersion: true, versions: { select: { version: true, content: true }, orderBy: { version: "desc" }, take: 1 } },
    });
    const byKey = new Map(entries.map((entry) => [entry.key, entry.versions[0]?.content]));
    if (contentKeys.some((key) => byKey.get(key) === undefined)) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "Some content entries are not published");

    const published = Object.fromEntries(contentKeys.map((key) => [key, byKey.get(key)])) as unknown as PublishedContentDto;
    await this.cache.set(PUBLISHED_CACHE_KEY, published, PUBLISHED_CACHE_TTL_MS);
    return published;
  }

  /** After a new version: the refresh is queued, and the entry is read as it now stands. */
  private async published(key: ContentKey, actorId: string, requestId: string): Promise<PublishResultDto> {
    const refresh = await this.publisher.afterPublish(actorId, requestId);
    const updated = await this.prisma.contentEntry.findUniqueOrThrow({ where: { key }, include: entryInclude });
    return { entry: toEntry(updated), refresh };
  }
}
