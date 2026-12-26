/**
 * A store's custom page as it is stored (docs/features/sites/custom-pages.md): a checked tree and
 * its own style sheet, never HTML. The API builds it from what the page editor or the Web designer
 * sends; the store's page draws it element by element, so nothing outside this file's lists can
 * reach a visitor. Live things (a product, a video) are blocks the platform draws. Pure.
 */
import { z } from "zod";

export const PAGE_BOUNDS = {
  /** Letters of HTML and of CSS taken in, before anything is read. */
  html: 100_000,
  css: 50_000,
  nodes: 1_500,
  depth: 24,
  pictures: 40,
  blocks: 20,
  alt: 160,
  href: 500,
  /** Products a grid shows. */
  gridMax: 12,
} as const;

/** The elements a page may be made of. */
export const PAGE_TAGS = [
  "div", "section", "article", "aside", "figure", "figcaption", "h1", "h2", "h3", "h4", "p", "span", "strong", "b", "em", "i", "u", "s", "small", "mark", "sub", "sup", "br", "hr",
  "ul", "ol", "li", "dl", "dt", "dd", "blockquote", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "a", "img", "details", "summary",
] as const;
export type PageTag = (typeof PAGE_TAGS)[number];
export const isPageTag = (tag: string): tag is PageTag => (PAGE_TAGS as readonly string[]).includes(tag);

/** Every class and id of a page starts with this, so none is a class of the store's own style sheet. */
export const PAGE_NAME_PREFIX = "cp-";
/** The class of the element a page is drawn in; each of the page's style rules starts with it. */
export const PAGE_SCOPE = "custom-page";

const id = z.uuid();
/** What the platform draws from live data: a price or a stock state is never written in a page. */
const namedBlockSchema = z.discriminatedUnion("block", [
  z.strictObject({ block: z.literal("product"), product: id }),
  z.strictObject({ block: z.literal("buy"), product: id }),
  z.strictObject({ block: z.literal("products"), category: id.nullable(), count: z.number().int().min(1).max(PAGE_BOUNDS.gridMax) }),
  z.strictObject({ block: z.literal("discount"), discount: id }),
  z.strictObject({ block: z.literal("chat") }),
  // A video another host plays, by its id there.
  z.strictObject({ block: z.literal("video"), host: z.enum(["youtube", "vimeo"]), video: z.string().regex(/^[A-Za-z0-9_-]{5,20}$/) }),
]);
/** A video block may instead show one of the workspace's own videos (one the team made), by its file's id: never both, never an address. */
const fileVideoSchema = z.strictObject({ block: z.literal("video"), file: id });
export const pageBlockSchema = z.union([namedBlockSchema, fileVideoSchema]);
export type PageBlock = z.infer<typeof pageBlockSchema>;
export type VideoBlock = Extract<PageBlock, { block: "video" }>;
/** Whether a video block shows a file of the workspace, not another host's player. */
export const isFileVideo = (block: VideoBlock): block is Extract<VideoBlock, { file: string }> => "file" in block;

export interface PageElement {
  tag: PageTag;
  /** Only the attributes the API's cleaner names; a picture's file is `file`, a file's id. */
  attrs?: Record<string, string>;
  children?: PageNode[];
}
export type PageNode = string | PageElement | PageBlock;

/** One language of a custom page. */
export interface PageBody {
  tree: PageNode[];
  /** Scoped to the page (`PAGE_SCOPE`) and made of allowed properties only. */
  css: string;
}

/** What a block shows is found by: the same block twice on a page shows the same. */
export const pageBlockKey = (block: PageBlock): string => Object.values(block).join(":");

const PAGES_PREFIX = "/pages/";
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Where a custom page is, inside its store: apart from every address the platform has or will have. */
export const customPagePath = (slug: string): string => `${PAGES_PREFIX}${slug}`;
/** The custom page a path inside a store names, or null. Whether the store has it is asked elsewhere. */
export function customSlugOf(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "");
  const slug = path.startsWith(PAGES_PREFIX) ? path.slice(PAGES_PREFIX.length) : "";
  return SLUG.test(slug) ? slug : null;
}

export const isPageBlock = (node: PageNode): node is PageBlock => typeof node === "object" && "block" in node;

/** The files a page shows. */
export function picturesInPage(tree: readonly PageNode[]): string[] {
  const found = new Set<string>();
  const walk = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      if (typeof node === "string" || isPageBlock(node)) continue;
      if (node.tag === "img" && node.attrs?.file) found.add(node.attrs.file);
      walk(node.children ?? []);
    }
  };
  walk(tree);
  return [...found];
}

/** The workspace's videos a page shows: the files its video blocks name. Another host's video is no file. */
export function videosInPage(tree: readonly PageNode[]): string[] {
  const found = new Set<string>();
  const walk = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      if (typeof node === "string") continue;
      if (isPageBlock(node)) {
        if (node.block === "video" && isFileVideo(node)) found.add(node.file);
      } else walk(node.children ?? []);
    }
  };
  walk(tree);
  return [...found];
}
