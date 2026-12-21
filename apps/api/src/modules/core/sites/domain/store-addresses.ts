import { Injectable } from "@nestjs/common";
import { AppConfig } from "@/config/app-config";
import { PrismaService } from "@/infra/database/prisma.service";
import { Entitlements } from "@/modules/core/entitlements/entitlements.module";
import { ownUrl } from "./own-domain-rules";
import { storeUrl } from "./slug-rules";

/**
 * The one answer to "what is this store's address": its own domain while that is live and the
 * plan includes one (docs/features/sites/own-domains.md), else its address on the stores domain.
 * Every link to a store (emails, posts, a payment's way back, the dashboard) is written from here.
 */
@Injectable()
export class StoreAddresses {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: Entitlements,
    private readonly config: AppConfig,
  ) {}

  /** The store's own hostname while its visitors are sent there, or null. */
  async ownHost(store: { id: string; workspaceId: string }): Promise<string | null> {
    const live = await this.prisma.storeDomain.findFirst({ where: { storeId: store.id, status: "live" }, select: { hostname: true } });
    if (!live) return null;
    return (await this.entitlements.website(store.workspaceId))?.ownDomain ? live.hostname : null;
  }

  /** The store's address to link to, or null when it has none or the API is not told where stores are served. */
  async urlOf(store: { id: string; workspaceId: string; slug: string | null }): Promise<string | null> {
    if (!store.slug) return null;
    const own = await this.ownHost(store);
    return own ? ownUrl(own, this.config.get("STORES_PREVIEW_URL")) : this.platformUrl(store.slug);
  }

  /** Its address on the stores domain, whatever domain it has. */
  platformUrl(slug: string | null): string | null {
    return storeUrl(slug, this.config.get("STORES_DOMAIN"), this.config.get("STORES_PREVIEW_URL"));
  }
}
