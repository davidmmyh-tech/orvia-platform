import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { AppConfig } from "@/config/app-config";
import { Briefs } from "@/modules/core/brief/brief.module";
import { SitesEvent } from "./sites.events";
import { storeUrl } from "./slug-rules";

/**
 * The brief's "where to send people" and the store (docs/features/sites/seo.md). Publishing a
 * store makes its address that link, whatever was there (owner, 2026-12-19). After that the link
 * follows the store only while it is still the store's address: a changed address is followed,
 * and a store that stops being public (unpublished, its address taken back) clears it. A link
 * the person typed since is theirs and is never touched. Never throws: a store is published
 * whether or not its brief could be written.
 */
@Injectable()
export class StoreBriefLink {
  constructor(
    private readonly briefs: Briefs,
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StoreBriefLink.name);
  }

  /** The store was published at this address. */
  published(workspaceId: string, slug: string | null, actorId: string | null): Promise<void> {
    return this.write(workspaceId, this.url(slug), undefined, actorId);
  }

  /** A public store's address changed. */
  moved(workspaceId: string, from: string | null, to: string, actorId: string | null): Promise<void> {
    return this.write(workspaceId, this.url(to), this.url(from), actorId);
  }

  /** The store at this address is no longer public. */
  withdrawn(workspaceId: string, slug: string | null, actorId: string | null): Promise<void> {
    const was = this.url(slug);
    return was ? this.write(workspaceId, null, was, actorId) : Promise.resolve();
  }

  private url(slug: string | null): string | null {
    return storeUrl(slug, this.config.get("STORES_DOMAIN"), this.config.get("STORES_PREVIEW_URL"));
  }

  /** `onlyFrom` undefined: whatever is there is replaced. Null: no address to compare with, so nothing is done. */
  private async write(workspaceId: string, to: string | null, onlyFrom: string | null | undefined, actorId: string | null): Promise<void> {
    if (onlyFrom === null || (to === null && onlyFrom === undefined)) return;
    try {
      const changed = await this.briefs.sendPeopleTo(workspaceId, to, onlyFrom, actorId);
      if (changed) this.logger.info({ event: SitesEvent.briefLinkSet, workspaceId, actorId, cleared: to === null }, "Brief link set to the store's address");
    } catch (error) {
      this.logger.warn({ event: SitesEvent.briefLinkFailed, workspaceId, err: error }, "Brief link could not be set to the store's address");
    }
  }
}
