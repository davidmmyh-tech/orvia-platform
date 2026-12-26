/**
 * From the API's custom page to what a template is handed (docs/features/sites/custom-pages.md):
 * the text of the language asked for, and what each live block shows now. Pure.
 */
import { catalogPath, isFileVideo, type Language, languagePrefix, type Localized, type PageBlock, pageBlockKey, type PageBody, type PageNode, type PictureFacts, textIn, type VideoFacts } from "@orvistra/templates";
import type { CustomPageView, PageBlockView } from "@orvistra/templates/view";
import { chatLink } from "./cart-rules";
import { type CardData, cardTools, type CatalogContext } from "./catalog-view";
import { shownVideo } from "./picture-addresses";
import type { PageRef } from "./site";

/** `PublicPageDto` of the API. */
export interface CustomPageData extends PageRef {
  description: Localized;
  bodies: Record<Language, PageBody | null>;
  products: CardData[];
  lists: Array<{ category: string | null; count: number; items: CardData[] }>;
  discounts: Array<{ id: string; code: string | null; name: Localized; valueKind: "percent" | "fixed"; value: number; minimumSubtotal: number | null; state: "active" | "scheduled" | "over"; endsAt: string | null }>;
  chatPhone: string | null;
  pictureFacts: Record<string, PictureFacts>;
  /** The workspace's videos its video blocks name, by file id. An older API does not say. */
  videoFacts?: Record<string, VideoFacts>;
}

/** The players a page may load, by the host's name in the page. The ones that set no cookie before a person plays. */
const VIDEO_ADDRESS: Record<"youtube" | "vimeo", (id: string) => string> = {
  youtube: (id) => `https://www.youtube-nocookie.com/embed/${id}`,
  vimeo: (id) => `https://player.vimeo.com/video/${id}?dnt=1`,
};

/** `context.t` speaks the page's language, whatever language the page's own text falls back to. */
export function customPageView(context: CatalogContext, data: CustomPageData): CustomPageView {
  const { site, base, t } = context;
  const { language, facts } = site;
  // A page written in one language shows it in both, marked as what it is.
  const written = data.bodies[language] ? language : facts.defaultLanguage;
  const body = data.bodies[written] ?? { tree: [], css: "" };
  const { say, money, card } = cardTools(context, data.pictureFacts);
  const products = new Map(data.products.map((item) => [item.id, item]));

  const viewOf = (block: PageBlock): PageBlockView | null => {
    if (block.block === "product" || block.block === "buy") {
      const item = products.get(block.product);
      if (!item) return null;
      return block.block === "product" ? { block: "product", card: card(item) } : { block: "buy", href: `${base}${languagePrefix(language, facts.defaultLanguage)}${catalogPath({ page: "product", slug: item.slug, key: item.key })}`, available: item.available };
    }
    if (block.block === "products") {
      const list = data.lists.find((item) => item.category === block.category && item.count === block.count);
      return list && list.items.length > 0 ? { block: "products", items: list.items.map(card) } : null;
    }
    if (block.block === "chat") return data.chatPhone ? { block: "chat", href: chatLink(data.chatPhone, t("storefront.page.chat.text", { page: say(data.title), store: facts.name })) } : null;
    if (block.block === "video") {
      if (!isFileVideo(block)) return { block: "video", src: VIDEO_ADDRESS[block.host](block.video) };
      // One of the store's own: drawn only while the workspace still has it.
      const facts = data.videoFacts?.[block.file];
      return facts ? { block: "video", video: shownVideo(base, block.file, facts) } : null;
    }
    const discount = data.discounts.find((item) => item.id === block.discount);
    if (!discount) return null;
    const off = discount.valueKind === "percent" ? t("storefront.page.offer.percent", { value: discount.value }) : t("storefront.page.offer.amount", { amount: money(discount.value) ?? "" });
    return {
      block: "discount",
      title: say(discount.name) || off,
      code: discount.code,
      state: discount.state,
      lines: [
        ...(say(discount.name) ? [off] : []),
        discount.code ? t("storefront.page.offer.code") : t("storefront.page.offer.auto"),
        ...(discount.minimumSubtotal ? [t("storefront.page.offer.minimum", { amount: money(discount.minimumSubtotal) ?? "" })] : []),
      ],
    };
  };

  const blocks: Record<string, PageBlockView> = {};
  const walk = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      if (typeof node === "string") continue;
      if ("block" in node) {
        const view = viewOf(node);
        if (view) blocks[pageBlockKey(node)] = view;
      } else walk(node.children ?? []);
    }
  };
  walk(body.tree);
  return { title: textIn(data.title, language, facts.defaultLanguage), tree: body.tree, css: body.css, language: written, blocks };
}
