import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "@/infra/database/prisma.service";
import { ProposalKinds } from "@/modules/core/ai/ai.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { storeNotSetUp } from "./errors";
import { SiteFills } from "./site-fills";
import { templateOf } from "./site-rules";
import { Stores } from "./stores";

const NOTE_MAX = 1_000;

const siteFill = z.object({
  note: z.string().trim().max(NOTE_MAX).default(""),
  pictures: z.boolean().default(true),
  film: z.boolean().default(false),
});

/**
 * Drafting the store's site, handed by the Team chat to the Web designer (docs/features/ai-and-chat.md,
 * Proposals): confirmed, it is the site editor's own fill action, on the store's template, by the
 * owner or an admin.
 */
@Injectable()
export class SiteProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly fills: SiteFills,
    private readonly stores: Stores,
    private readonly prisma: PrismaService,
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
      confirm: async ({ workspaceId, userId }, payload) => {
        await this.stores.assertOpen();
        const store = await this.prisma.store.findUnique({ where: { workspaceId }, select: { templateKey: true } });
        if (!store) throw storeNotSetUp();
        const template = templateOf(store.templateKey);
        const fill = await this.fills.start(workspaceId, userId, { template: template.key, version: template.version, ...(payload.note ? { note: payload.note } : {}), pictures: payload.pictures, videos: payload.film });
        return { target: "site_fill", id: fill.id };
      },
    });
  }
}
