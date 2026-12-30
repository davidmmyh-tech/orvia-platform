import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { ProposalKinds, Proposals } from "@/modules/core/ai/ai.module";
import { Catalogs } from "@/modules/core/commerce/commerce.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { PAGE_KIND_SHAPE, pageKindOf } from "@/modules/core/team/team.module";
import { pageNotFound } from "./errors";
import { pagesNote } from "./page-run-rules";
import { PageRuns } from "./page-runs";
import { PAGE_LIMITS } from "./page-rules";
import { StorePages } from "./store-pages";

const NOTE_MAX = 1_000;

const page = z.object({
  title: z.string().trim().min(1).max(PAGE_LIMITS.title),
  note: z.string().trim().min(1).max(NOTE_MAX),
  // One that is none of ours is as if none was said: the Web designer then settles on one.
  pageKind: z.unknown().transform(pageKindOf).nullish(),
  // Left out: made for a new page, and a page written again keeps the ones it has.
  pictures: z.boolean().nullish(),
  // A page this chat asked for: it is written again, what the note does not speak of kept. None: a new page.
  changes: z.uuid().nullish(),
});

/**
 * A page of the store, handed by the Team chat to the Web designer (docs/features/ai-and-chat.md,
 * Proposals): confirmed, a new page is made, or one this chat asked for before is written again,
 * by the page editor's own action, as a draft that only a person publishes. The owner and admins
 * confirm it.
 */
@Injectable()
export class PageProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly pages: StorePages,
    private readonly runs: PageRuns,
    private readonly catalogs: Catalogs,
    private readonly stores: Stores,
    private readonly proposals: Proposals,
    private readonly flags: FeatureFlags,
  ) {}

  /** The pages the proposals of one chat asked for that the store still has. */
  private async ofChat(workspaceId: string, conversationId: string) {
    return this.runs.standing(workspaceId, await this.proposals.startedBy(workspaceId, conversationId));
  }

  onModuleInit(): void {
    this.kinds.register({
      kind: "page",
      about: `a new page of the store, written by the Web designer as a draft: {"title": "its title, under ${PAGE_LIMITS.title} characters", "pageKind": what kind of page it is, "note": "what the page is for and the facts it needs, as the person gave them", "changes": only for a page of this chat that is written again in another way, its id}. "pageKind" is ${PAGE_KIND_SHAPE} Only the owner and admins confirm it.`,
      schema: page,
      role: () => "web",
      managersOnly: true,
      offered: async () => (await this.flags.isEnabled("sites")) && (await this.flags.isEnabled("site_pages")),
      standing: async (workspaceId, conversationId) => pagesNote(await this.ofChat(workspaceId, conversationId)),
      replaces: async (workspaceId, conversationId, { changes }) => (changes ? (await this.ofChat(workspaceId, conversationId)).filter((page) => page.id === changes).map((page) => page.id) : []),
      confirm: async ({ workspaceId, userId, conversationId }, payload) => {
        await this.stores.assertOpen();
        await this.pages.assertOpen();
        if (payload.changes) {
          // Its note says only what to change: without that page there is nothing to write from.
          if (!(await this.ofChat(workspaceId, conversationId)).some((page) => page.id === payload.changes)) throw pageNotFound();
          await this.runs.start(workspaceId, payload.changes, userId, { note: payload.note, ...(payload.pageKind ? { kind: payload.pageKind } : {}), pictures: payload.pictures ?? false });
          return { target: "page", id: payload.changes };
        }
        const { defaultLanguage } = await this.catalogs.storeOf(workspaceId);
        const made = await this.pages.create(workspaceId, { kind: "extra", title: { [defaultLanguage]: payload.title } }, userId);
        await this.runs.start(workspaceId, made.id, userId, { note: payload.note, ...(payload.pageKind ? { kind: payload.pageKind } : {}), pictures: payload.pictures ?? true });
        return { target: "page", id: made.id };
      },
    });
  }
}
