import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { ProposalKinds } from "@/modules/core/ai/ai.module";
import { Catalogs } from "@/modules/core/commerce/commerce.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { PageRuns } from "./page-runs";
import { PAGE_LIMITS } from "./page-rules";
import { StorePages } from "./store-pages";

const NOTE_MAX = 1_000;

const page = z.object({
  title: z.string().trim().min(1).max(PAGE_LIMITS.title),
  note: z.string().trim().min(1).max(NOTE_MAX),
});

/**
 * A page of the store, handed by the Team chat to the Web designer (docs/features/ai-and-chat.md,
 * Proposals): confirmed, a new page is made and written by the page editor's own action, as a
 * draft that only a person publishes. The owner and admins confirm it.
 */
@Injectable()
export class PageProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly pages: StorePages,
    private readonly runs: PageRuns,
    private readonly catalogs: Catalogs,
    private readonly stores: Stores,
    private readonly flags: FeatureFlags,
  ) {}

  onModuleInit(): void {
    this.kinds.register({
      kind: "page",
      about: `a new page of the store, written by the Web designer as a draft: {"title": "its title, under ${PAGE_LIMITS.title} characters", "note": "what the page is for and what it should say"}. Only the owner and admins confirm it.`,
      schema: page,
      role: () => "web",
      managersOnly: true,
      offered: async () => (await this.flags.isEnabled("sites")) && (await this.flags.isEnabled("site_pages")),
      confirm: async ({ workspaceId, userId }, payload) => {
        await this.stores.assertOpen();
        await this.pages.assertOpen();
        const { defaultLanguage } = await this.catalogs.storeOf(workspaceId);
        const made = await this.pages.create(workspaceId, { kind: "extra", title: { [defaultLanguage]: payload.title } }, userId);
        await this.runs.start(workspaceId, made.id, userId, { note: payload.note, pictures: true });
        return { target: "page", id: made.id };
      },
    });
  }
}
