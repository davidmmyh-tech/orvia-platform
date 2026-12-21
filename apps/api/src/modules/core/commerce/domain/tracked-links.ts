import { randomBytes } from "node:crypto";
import { HttpStatus, Injectable, type OnModuleInit } from "@nestjs/common";
import { LINK_CODE_LENGTH, readTouch, trackedUrl } from "@orvistra/templates";
import { AppException } from "@/common/errors/app-exception";
import { ErrorCode } from "@/common/errors/error-codes";
import type { PostChannel } from "@/generated/prisma/enums";
import { Clock } from "@/infra/clock/clock";
import { PrismaService } from "@/infra/database/prisma.service";
import { Stores } from "@/modules/core/sites/sites.module";
import { type LinkedPost, PostLinks, type PostLinkSource, type StoreLink } from "@/modules/core/social/social.module";
import { linkCodeOf, linkKeyOf } from "./tracked-link-rules";
import { LINK_CHANNELS, type StoreLinksDto } from "./tracked-links.dto";

/** Where a visit or an order came from, checked: a link is one this store has. */
export type Source = { kind: "direct" | "search"; linkId: null } | { kind: "link"; linkId: string };
const DIRECT: Source = { kind: "direct", linkId: null };

/** How a source is named in the counters: bounded, since a link must exist. */
export const sourceName = (source: Source): string => source.linkId ?? source.kind;

/**
 * A store's tracked links (docs/features/commerce/tracked-links.md): one per channel, campaign and
 * post, made when first needed and the same ever after. A link's code is all a visitor's browser
 * is given; what it stands for is read here. A code this store does not have stands for nothing.
 */
@Injectable()
export class TrackedLinks implements PostLinkSource, OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stores: Stores,
    private readonly posts: PostLinks,
    private readonly clock: Clock,
  ) {}

  /** Posts ask here for the link they carry. */
  onModuleInit(): void {
    this.posts.use(this);
  }

  /** The address posts link to: the store's, while visitors can open it. */
  async address(workspaceId: string): Promise<string | null> {
    return (await this.stores.publicOf(workspaceId))?.url ?? null;
  }

  /** The link a post carries, or null while its workspace has no public store. The same for every try of its send. */
  async forPost(post: LinkedPost): Promise<StoreLink | null> {
    const store = await this.stores.publicOf(post.workspaceId);
    if (!store) return null;
    const code = await this.codeOf(store.id, { channel: post.channel, campaignId: post.campaignId, postId: post.id });
    return { address: store.url, code };
  }

  /** The links a person copies: one per channel, for a campaign of theirs or for none. */
  async forWorkspace(workspaceId: string, campaignId: string | null): Promise<StoreLinksDto> {
    if (campaignId && !(await this.prisma.campaign.findFirst({ where: { id: campaignId, workspaceId }, select: { id: true } }))) throw new AppException(ErrorCode.not_found, HttpStatus.NOT_FOUND, "No such campaign");
    const store = await this.stores.publicOf(workspaceId);
    if (!store) return { public: false, links: [] };
    const links = await Promise.all(LINK_CHANNELS.map(async (channel) => ({ channel, url: trackedUrl(store.url, await this.codeOf(store.id, { channel, campaignId, postId: null })) })));
    return { public: true, links };
  }

  /** What the touches the sites app forwarded stand for in this store: the first that stands for something. */
  async source(storeId: string, ...touches: readonly (string | null | undefined)[]): Promise<Source> {
    const now = this.clock.now();
    for (const value of touches) {
      const touch = readTouch(value, now);
      if (touch?.kind === "search") return { kind: "search", linkId: null };
      if (touch?.kind !== "link") continue;
      const link = await this.prisma.trackedLink.findFirst({ where: { code: touch.code, storeId }, select: { id: true } });
      if (link) return { kind: "link", linkId: link.id };
    }
    return DIRECT;
  }

  private async codeOf(storeId: string, link: { channel: PostChannel; campaignId: string | null; postId: string | null }): Promise<string> {
    const key = linkKeyOf(link);
    const where = { storeId_key: { storeId, key } };
    const found = await this.prisma.trackedLink.findUnique({ where, select: { code: true } });
    if (found) return found.code;
    const campaign = link.campaignId ? await this.prisma.campaign.findUnique({ where: { id: link.campaignId }, select: { title: true } }) : null;
    // Two asking at once: the second finds the first's.
    await this.prisma.trackedLink.createMany({ data: [{ storeId, key, ...link, campaignTitle: campaign?.title ?? null, code: linkCodeOf(randomBytes(LINK_CODE_LENGTH)), createdAt: this.clock.now() }], skipDuplicates: true });
    return (await this.prisma.trackedLink.findUniqueOrThrow({ where, select: { code: true } })).code;
  }
}
