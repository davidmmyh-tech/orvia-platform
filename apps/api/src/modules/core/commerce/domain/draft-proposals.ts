import { Injectable, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { ProposalKinds } from "@/modules/core/ai/ai.module";
import { FeatureFlags } from "@/modules/core/flags/flags.module";
import { Stores } from "@/modules/core/sites/sites.module";
import { MAX_PICTURES } from "./catalog-rules";
import { DRAFT_WORDS_MAX, DRAFTS_PER_REQUEST, wordsTogether } from "./product-draft-rules";
import { ProductDrafts } from "./product-drafts";

const productDrafts = z.object({
  items: z
    .array(
      z.object({
        words: z.string().trim().min(1).max(DRAFT_WORDS_MAX),
        fileIds: z.array(z.uuid()).max(MAX_PICTURES).default([]),
        productId: z.uuid().nullish(),
        // A draft of this chat that nobody decided on yet: it is made again in its place (ProductDrafts.askedIn). None: a draft more, unless `productId` has one waiting here (`meant`).
        changes: z.uuid().nullish(),
      }),
    )
    .min(1)
    .max(DRAFTS_PER_REQUEST),
});

type DraftItem = z.infer<typeof productDrafts>["items"][number];

/**
 * Products the Team chat hands to the Store manager (docs/features/ai-and-chat.md, Proposals):
 * confirmed, each is drafted by the Store manager's own service, and is a draft until approved on
 * the products page.
 */
@Injectable()
export class DraftProposals implements OnModuleInit {
  constructor(
    private readonly kinds: ProposalKinds,
    private readonly drafts: ProductDrafts,
    private readonly stores: Stores,
    private readonly flags: FeatureFlags,
  ) {}

  onModuleInit(): void {
    this.kinds.register({
      kind: "product_drafts",
      about: [
        `products for the store, prepared by the Store manager as drafts: {"items": [{"words": "everything known about one product", "fileIds": [ids of its pictures: ones the person sent, or product shots made in this chat and approved], "productId": the id of a product to improve, or null for a new one, "changes": only for a draft of this chat that is not approved yet and is made again in another way, its id}]}, up to ${DRAFTS_PER_REQUEST} products.`,
        `The Store manager sees only "words" and the pictures, never this chat, so "words" (up to ${DRAFT_WORDS_MAX} characters) carries everything the person said about that product anywhere in the chat, with their own numbers (a new price or stock number of a product in the store takes the place of the old one: how many are in stock is the whole number there is, never how many more came in): its name, what it is and who it is for, each option with every one of its values by name (a size, a colour, a flavour), its price, how many are in stock, the category it belongs in, and every fact worth a line on its page (what it is made of, weight or volume, how many in a pack, how to use or keep it). Every picture the person sent of it in this chat goes in "fileIds", the clearest first: it becomes the product's cover.`,
        "Product shots the team made in this chat and the person approved are listed, with their file ids, under the work asked for in this chat. Which pictures go on the product is the person's choice, never yours: when there are approved shots of it and photos the person sent, and they have not said which they want, ask once before you propose, as options to pick from: the new shots, their own photos, or both. Then \"fileIds\" holds exactly what they chose; for both, the shots first unless they say otherwise. When they already said (\"use the new images\", \"use my photos\"), do not ask; when they leave it to you, use the shots. Say in the reply which pictures the product gets. When the person asks for shots and for the product with those shots, propose the shots first and the product once they approved them: a product proposed before that has only the photos. For a product already in the store that should have the shots, propose it again with its \"productId\" (read \"products\") and the shots: they go before the pictures it has, which stay, and the person takes one off on the product's page; say so. Never ask the person for a file id or to send again what the team made here.",
        "Before proposing, look at what is still missing for a full product page: pictures of the product, a price, how many are in stock, the values of an option the person only counted (\"3 sizes\" names none). If something is, ask for all of it once, in one short list: for pictures, ask them to send the product's photos here in the chat; say they can skip any. Then propose with what you have, in the reply to their answer, whatever it leaves out. Do not ask twice, and never invent a price, a stock number, a fact or a picture: a product with no photo from the person is proposed with \"fileIds\" empty.",
        "A picture goes in a product's \"fileIds\" only when it shows that product as it is sold. Compare what each picture shows with what is sold: one item where a pack or a set is sold, another size, colour or flavour, the item without its packaging, several products in one shot. When they differ, never use it silently and never leave it out silently: say in a line what the picture shows and what the product is, and let the person choose: use it as it is, send another photo, or, when you can propose product_work, have the Designer make shots from that photo, within what product_work says shots can show; for anything else, only a photo of that very product will do, and you say so. The same photo may be right for one product and wrong for another in the same request.",
      ].join(" "),
      schema: productDrafts,
      // The Store manager's name: this is the one work it is handed.
      aliases: ["store"],
      dropped: (written, sent, drop, made) => {
        const items = (written as { items?: unknown } | null)?.items;
        for (const [index, item] of (Array.isArray(items) ? items : []).entries()) {
          const ids = (item as { fileIds?: unknown } | null)?.fileIds;
          if (Array.isArray(ids) && ids.some((id) => typeof id !== "string" || !(sent.has(id) || made.has(id)))) drop({ part: "photo", path: `items.${String(index)}.fileIds`, code: "not_sent", fix: "a picture is named by the file id of one the person sent in this chat, or of an approved shot made in it, copied whole" });
        }
      },
      role: () => "store",
      // A product's pictures are the person's own from this chat, or shots made from them here and approved: any other id is left out, and the product is drafted without it.
      keepPictures: (payload, sent, made) => ({ ...payload, items: payload.items.map((item) => ({ ...item, fileIds: item.fileIds.filter((id) => sent.has(id) || made.has(id)) })) }),
      offered: () => this.flags.isEnabled("sites"),
      standing: (workspaceId, conversationId) => this.drafts.toldOf(workspaceId, conversationId),
      replaces: async (workspaceId, conversationId, payload) => {
        const asked = await Promise.all(payload.items.map((item) => this.meant(workspaceId, conversationId, item)));
        return asked.flatMap(({ again }) => (again ? [again] : []));
      },
      confirm: async ({ workspaceId, userId, conversationId }, payload) => {
        await this.stores.assertOpen();
        const asked = await Promise.all(payload.items.map((item) => this.meant(workspaceId, conversationId, item)));
        const made = await this.drafts.ask(workspaceId, userId, { items: asked.map(({ item }) => item) }, asked.map(({ again }) => again));
        return { target: "product_drafts", id: made[0]?.id ?? null, ids: made.map((draft) => draft.id) };
      },
    });
  }

  /**
   * What an item is asked of: the draft it takes the place of (`again`), or a new one. The model
   * names the draft it changes; one that names only the product, while this chat has a draft of it
   * waiting, can mean nothing else (seen in a trial: a second price left the first one there to
   * approve, and was then refused). That draft's words and pictures go with it, as the model did
   * not know it was changing them.
   */
  private async meant(workspaceId: string, conversationId: string, { changes, productId, ...item }: DraftItem): Promise<{ item: { words: string; fileIds: string[]; productId?: string }; again: string | null }> {
    const before = changes ? await this.drafts.askedIn(workspaceId, conversationId, changes) : null;
    if (before) {
      const about = "productId" in before ? before.productId : productId;
      return { item: { ...item, ...(about ? { productId: about } : {}) }, again: "draftId" in before ? before.draftId : null };
    }
    if (!productId) return { item, again: null };
    const open = await this.drafts.openFor(workspaceId, conversationId, productId);
    const words = open && wordsTogether(item.words, open.words);
    if (!open || !words) return { item: { ...item, productId }, again: null };
    return { item: { words, fileIds: item.fileIds.length > 0 ? item.fileIds : open.fileIds, productId }, again: open.draftId };
  }
}
