import { Injectable } from "@nestjs/common";
import type { PostChannel } from "@/generated/prisma/enums";
import type { StoreLink } from "./post-link-rules";

/** The post a link is for. */
export interface LinkedPost {
  id: string;
  workspaceId: string;
  campaignId: string;
  channel: PostChannel;
}

/** Whoever knows a workspace's store. */
export interface PostLinkSource {
  /** The address posts link to, or null while visitors cannot open the store. */
  address(workspaceId: string): Promise<string | null>;
  /** The link this post carries, the same for every try of its send, or null as above. */
  forPost(post: LinkedPost): Promise<StoreLink | null>;
}

/**
 * Where posts get the link to their workspace's store. The store module adds itself at start:
 * it builds on the team, which builds on this module, so this one cannot ask it by name.
 */
@Injectable()
export class PostLinks implements PostLinkSource {
  private source: PostLinkSource | null = null;

  use(source: PostLinkSource): void {
    this.source = source;
  }

  address(workspaceId: string): Promise<string | null> {
    return this.known().address(workspaceId);
  }

  forPost(post: LinkedPost): Promise<StoreLink | null> {
    return this.known().forPost(post);
  }

  /** None is a module left out at start, never a state to work around. */
  private known(): PostLinkSource {
    if (!this.source) throw new Error("No source of store links: CommerceModule is not loaded");
    return this.source;
  }
}
