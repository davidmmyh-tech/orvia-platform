import { Injectable } from "@nestjs/common";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { LandingPages } from "./landing-pages";
import { makersNow } from "./plan-rules";
import type { RoleId } from "./roles";

/**
 * The roles a plan of a workspace may give work to now (docs/features/plan-and-tasks.md): the one
 * answer, read by whoever writes a plan (Plans), checks one (Plans.adopt) or tells the Team chat
 * what it may plan in a chat (TeamProposals), so none of them offers work the others refuse.
 */
@Injectable()
export class PlanMakers {
  constructor(
    private readonly landingPages: LandingPages,
    private readonly flags: FeatureFlags,
  ) {}

  /** A landing page only where the store can have one, a video only while videos are on (flag `ai_video`). */
  async of(workspaceId: string): Promise<RoleId[]> {
    const [pages, videos] = await Promise.all([this.landingPages.offered(workspaceId), this.flags.isEnabled("ai_video")]);
    return makersNow({ pages, videos });
  }
}
