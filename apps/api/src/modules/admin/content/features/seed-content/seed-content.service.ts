import { Injectable } from "@nestjs/common";
import { contentKeys, localContent } from "@orvia/content";
import { PinoLogger } from "nestjs-pino";
import type { Prisma } from "../../../../../generated/prisma/client";
import { Clock } from "../../../../../infra/clock/clock";
import { PrismaService } from "../../../../../infra/database/prisma.service";
import { ContentPublisher } from "../../domain/content-publisher";
import { assertPublishable } from "../../domain/content-validation";
import { ContentEvent } from "../../domain/content.events";

/**
 * Stores the repo's content (@orvia/content local files) as version 1 of every entry
 * that does not exist yet. Safe to run again: existing entries are never touched.
 * No landing refresh: the landing already shows the same content.
 */
@Injectable()
export class SeedContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: ContentPublisher,
    private readonly clock: Clock,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SeedContentService.name);
  }

  /** Returns the keys it seeded. */
  async seed(): Promise<string[]> {
    const existing = new Set((await this.prisma.contentEntry.findMany({ select: { key: true } })).map((entry) => entry.key));
    const seeded: string[] = [];
    for (const key of contentKeys) {
      if (existing.has(key)) continue;
      const content = assertPublishable(key, localContent[key]) as Prisma.InputJsonValue;
      const created = await this.prisma.contentEntry.createMany({
        data: { key, draft: content, draftVersion: 1, draftUpdatedAt: this.clock.now() },
        skipDuplicates: true,
      });
      if (created.count === 0) continue; // seeded by another run at the same moment
      await this.publisher.addVersion({ key, content, actorId: null, draftVersion: 1 });
      seeded.push(key);
    }
    this.logger.info({ event: ContentEvent.seeded, count: seeded.length }, "Content seeded");
    return seeded;
  }
}
