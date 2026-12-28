import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { ProposalKinds } from "@/modules/core/ai/ai.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { siteStandingNote } from "./site-fill-rules";
import { SiteFills } from "./site-fills";
import { Stores } from "./stores";

const NOTE_MAX = 1_000;

const siteFill = z.object({
  note: z.string().trim().max(NOTE_MAX).default(""),
  // Left out: made on a first draft, kept as they are when a draft that waits is changed (SiteFills.ask).
  pictures: z.boolean().nullish(),
  film: z.boolean().default(false),
});

/**
 * Drafting the store's site, handed by the Team chat to the Web designer (docs/features/ai-and-chat.md,
 * Proposals): confirmed, it is the site editor's own fill action, on the store's template, by the
 * owner or an admin. While a draft waits for its answer, it is a change of that draft.
 */
@Injectable()
export class SiteProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly fills: SiteFills,
    private readonly stores: Stores,
    private readonly flags: FeatureFlags,
  ) {}

  onModuleInit(): void {
    this.kinds.register({
      kind: "site_fill",
      about: 'the Web designer drafts the whole store site from the brief, and the Designer its pictures: {"note": "what to keep in mind, from the person", "pictures": true, "film": false}. Where the template of the store opens on a film of the product and has none yet, "film": true has the Videographer make it from the photos of the product, which costs far more than a picture. On a public store it becomes a proposal to approve in the editor. Only the owner and admins confirm it.',
      schema: siteFill,
      role: () => "web",
      managersOnly: true,
      offered: () => this.flags.isEnabled("sites"),
      // A store has one draft at a time, whichever chat or page asked for it.
      standing: async (workspaceId) => {
        const draft = await this.fills.standing(workspaceId);
        return draft ? siteStandingNote(draft.state) : "";
      },
      replaces: async (workspaceId) => {
        const draft = await this.fills.standing(workspaceId);
        return draft?.state === "waiting" ? [draft.fillId] : [];
      },
      confirm: async ({ workspaceId, userId }, { note, pictures, film }) => {
        await this.stores.assertOpen();
        return { target: "site_fill", id: (await this.fills.ask(workspaceId, userId, { note, pictures, videos: film })).id };
      },
    });
  }
}
