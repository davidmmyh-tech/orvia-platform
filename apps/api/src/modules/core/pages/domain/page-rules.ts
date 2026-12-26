/** What a store's custom pages may be (docs/features/sites/custom-pages.md). Pure: no database, no clock. */
import { isPageBlock, type Language, type PageBlock, type PageBody, type PageNode, picturesInPage, videosInPage } from "@orvistra/templates";

export const PAGE_LIMITS = {
  /** A store's pages in all. */
  perStore: 50,
  /** Pages in the store's menu: more would not fit its header. */
  inMenu: 5,
  title: 80,
  description: 200,
  slug: 60,
} as const;

export type PageBodies = Partial<Record<Language, PageBody>>;

const LANGUAGES = ["en", "ar"] as const satisfies readonly Language[];
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A stored page's bodies, which only the cleaner writes. A language that does not read is as if never written. */
export function bodiesOf(stored: unknown): PageBodies {
  const from = isRecord(stored) ? stored : {};
  const bodies: PageBodies = {};
  for (const language of LANGUAGES) {
    const body = from[language];
    if (isRecord(body) && Array.isArray(body.tree) && typeof body.css === "string") bodies[language] = { tree: body.tree as PageNode[], css: body.css };
  }
  return bodies;
}

const treesOf = (bodies: PageBodies): PageNode[][] => Object.values(bodies).map((body) => body.tree);
/** The pictures a page shows, in both languages. */
export const filesIn = (bodies: PageBodies): string[] => [...new Set(treesOf(bodies).flatMap((tree) => picturesInPage(tree)))];
/** The workspace's videos a page shows (its video blocks that name a file), in both languages. */
export const videosIn = (bodies: PageBodies): string[] => [...new Set(treesOf(bodies).flatMap((tree) => videosInPage(tree)))];
/** Every file of the workspace a page shows: what a public page gets public copies of, and what its store may be asked for. */
export const shownIn = (bodies: PageBodies): string[] => [...filesIn(bodies), ...videosIn(bodies)];

/**
 * Pictures made for a page put where they were waited for: `made` gives the file for each id that
 * stood in its place. Null is one that was not made: it goes, with whatever held nothing else, so
 * no empty column is left. A picture that stood for nothing is left as it is.
 */
export function withPictures(tree: readonly PageNode[], made: ReadonlyMap<string, string | null>): PageNode[] {
  return tree.flatMap((node): PageNode[] => {
    if (typeof node === "string" || isPageBlock(node)) return [node];
    const stand = node.tag === "img" ? node.attrs?.file : undefined;
    if (stand !== undefined && made.has(stand)) {
      const file = made.get(stand);
      return file ? [{ ...node, attrs: { ...node.attrs, file } }] : [];
    }
    if (!node.children) return [node];
    const children = withPictures(node.children, made);
    const emptied = children.length < node.children.length && children.every((child) => typeof child === "string" && child.trim() === "");
    return emptied ? [] : [{ ...node, children }];
  });
}

/** Every live block of a page, in both languages. */
export function blocksIn(bodies: PageBodies): PageBlock[] {
  const found: PageBlock[] = [];
  const walk = (nodes: readonly PageNode[]): void => {
    for (const node of nodes) {
      if (typeof node === "string") continue;
      if (isPageBlock(node)) found.push(node);
      else walk(node.children ?? []);
    }
  };
  treesOf(bodies).forEach(walk);
  return found;
}

/** Whether a body shows anything: a word, a picture or a block. An empty page is not published. */
export function showsAnything(body: PageBody | undefined): boolean {
  const any = (nodes: readonly PageNode[]): boolean => nodes.some((node) => (typeof node === "string" ? node.trim() !== "" : isPageBlock(node) || node.tag === "img" || any(node.children ?? [])));
  return body !== undefined && any(body.tree);
}

export type PageMissing = "title" | "body";
/** What a page still needs before it is public: its title and its content, in the store's default language. */
export function missingToPublish(page: { title: Record<Language, string>; bodies: PageBodies }, defaultLanguage: Language): PageMissing[] {
  return [...(page.title[defaultLanguage] ? [] : ["title" as const]), ...(showsAnything(page.bodies[defaultLanguage]) ? [] : ["body" as const])];
}

export type PageState = "draft" | "public" | "changed";
/** `changed`: public, with edits a visitor does not see yet. */
export const pageStateOf = (page: { publishedAt: Date | null; revision: number; liveRevision: number | null }): PageState =>
  page.publishedAt === null ? "draft" : page.revision === page.liveRevision ? "public" : "changed";
