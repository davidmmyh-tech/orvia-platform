import { Injectable } from "@nestjs/common";
import { PinoLogger } from "nestjs-pino";
import { INTERNAL_KEY_HEADER } from "@/common/security/internal-key";
import { AppConfig } from "@/config/app-config";
import { SitesEvent } from "./sites.events";

const CLEAR_TIMEOUT_MS = 5000;

/**
 * Tells the sites app to forget what it remembers about a store (docs/features/sites/publishing.md):
 * which store its address leads to, and its cached pages. Called after the change is saved. A
 * call that fails is logged and nothing more: the sites app's own time limits show the change
 * within a minute, so the change itself never fails because of it.
 */
@Injectable()
export class SitesCache {
  constructor(
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SitesCache.name);
  }

  /** `slugs`: every address the change touched (the old one and the new one when it moved). */
  async clear(storeId: string, slugs: readonly (string | null)[]): Promise<void> {
    const url = this.config.get("SITES_REVALIDATE_URL");
    const key = this.config.get("STOREFRONT_INTERNAL_KEY");
    if (!url || !key) return;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { [INTERNAL_KEY_HEADER]: key, "content-type": "application/json" },
        body: JSON.stringify({ storeId, slugs: slugs.filter((slug): slug is string => slug !== null) }),
        signal: AbortSignal.timeout(CLEAR_TIMEOUT_MS),
      });
      if (!res.ok) this.logger.warn({ event: SitesEvent.cacheClearFailed, storeId, status: res.status }, "The sites app refused to clear a store's cache");
    } catch (error) {
      this.logger.warn({ event: SitesEvent.cacheClearFailed, storeId, reason: (error as Error).name }, "The sites app could not be told to clear a store's cache");
    }
  }
}
