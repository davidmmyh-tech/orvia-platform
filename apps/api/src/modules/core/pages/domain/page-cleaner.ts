/**
 * A custom page made safe (docs/features/sites/custom-pages.md): the HTML of the page editor or of
 * the Web designer is read as a browser would read it, and a tree is built from it that holds only
 * what is listed here. Nothing is carried over because it looked harmless, and no HTML is stored.
 * Pure: whether a product or a picture is the store's own is asked elsewhere.
 */
import { isPageBlock, isPageTag, isRichLink, PAGE_BOUNDS, type PageBlock, type PageBody, pageBlockSchema, type PageElement, type PageNode, type PageTag } from "@orvistra/templates";
import { type DefaultTreeAdapterTypes, parseFragment } from "parse5";
import { cleanPageCss, pageName } from "./page-css";

/** Why a page is refused whole. Everything else is left out and said in `removed`. */
export const PAGE_RULES = ["too_long", "too_many_nodes", "too_deep", "too_many_pictures", "too_many_blocks", "unreadable"] as const;
export type PageRule = (typeof PAGE_RULES)[number];

export const REMOVED_KINDS = ["element", "attribute", "link", "picture", "block", "rule", "style"] as const;
export interface Removed {
  kind: (typeof REMOVED_KINDS)[number];
  name: string;
}
const REMOVED_MAX = 50;

/** Drawn as another element, with what is in it kept. Any other element not listed goes with its contents. */
const DRAWN_AS: Readonly<Record<string, PageTag>> = { main: "div", header: "div", footer: "div", nav: "div", center: "div", address: "div", h5: "h4", h6: "h4", button: "span", label: "span", font: "span", time: "span", cite: "em", del: "s", ins: "u" };
/** Where white space between elements is only the layout of the source. */
const NO_LOOSE_TEXT: ReadonlySet<string> = new Set(["table", "thead", "tbody", "tfoot", "tr", "ul", "ol", "dl"]);
const EMPTY_TAGS: ReadonlySet<string> = new Set(["br", "hr", "img"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SMALL_NUMBER = /^[1-9]\d?$/;

class Refused extends Error {
  constructor(readonly rule: PageRule) {
    super(rule);
  }
}

type Source = DefaultTreeAdapterTypes.ChildNode;
type SourceElement = DefaultTreeAdapterTypes.Element;
const isElement = (node: Source): node is SourceElement => "tagName" in node;

export function cleanPage(html: string, css: string): { body: PageBody; removed: Removed[] } | { rule: PageRule } {
  const removed = new Map<string, Removed>();
  const drop = (kind: Removed["kind"], name: string): void => {
    if (removed.size < REMOVED_MAX) removed.set(`${kind}:${name}`, { kind, name: name.slice(0, 80) });
  };
  try {
    if (html.length > PAGE_BOUNDS.html || css.length > PAGE_BOUNDS.css) throw new Refused("too_long");
    const tree = new TreeBuilder(drop).build(parseFragment(html).childNodes);
    return { body: { tree, css: cleanPageCss(css, drop) }, removed: [...removed.values()] };
  } catch (error) {
    if (error instanceof Refused) return { rule: error.rule };
    // Nesting deep enough to exhaust a parser: refused like anything else that cannot be read.
    if (error instanceof RangeError) return { rule: "unreadable" };
    throw error;
  }
}

class TreeBuilder {
  private nodes = 0;
  private pictures = 0;
  private blocks = 0;
  private titled = false;

  constructor(private readonly drop: (kind: Removed["kind"], name: string) => void) {}

  build(source: readonly Source[]): PageNode[] {
    return this.children(source, null, 1);
  }

  private children(source: readonly Source[], parent: PageTag | null, depth: number): PageNode[] {
    if (depth > PAGE_BOUNDS.depth) throw new Refused("too_deep");
    const kept: PageNode[] = [];
    for (const node of source) {
      const made = isElement(node) ? this.element(node, depth) : node.nodeName === "#text" && "value" in node ? this.text(node.value, parent) : null;
      if (made === null) continue;
      this.nodes += 1;
      if (this.nodes > PAGE_BOUNDS.nodes) throw new Refused("too_many_nodes");
      const last = kept.at(-1);
      // Two texts side by side are one, so a page cleaned again is the same page.
      if (typeof made === "string" && typeof last === "string") kept[kept.length - 1] = `${last}${made}`.replace(/ {2,}/g, " ");
      else kept.push(made);
    }
    return kept;
  }

  private text(value: string, parent: PageTag | null): string | null {
    const words = value.replace(/[\s\0]+/g, " ");
    return words === "" || (words === " " && (parent === null || NO_LOOSE_TEXT.has(parent))) ? null : words;
  }

  private element(source: SourceElement, depth: number): PageElement | PageBlock | null {
    const given = new Map(source.attrs.map((attr) => [attr.name.toLowerCase(), attr.value]));
    if (given.has("data-block")) return this.block(given);
    const asked = source.tagName.toLowerCase();
    const named = Object.hasOwn(DRAWN_AS, asked) ? DRAWN_AS[asked]! : asked;
    // Another namespace (svg, math) has rules of its own: nothing of it is read.
    if (source.namespaceURI !== "http://www.w3.org/1999/xhtml" || !isPageTag(named)) {
      this.drop("element", asked);
      return null;
    }
    // One title to a page: the first.
    const tag = named === "h1" && this.titled ? "h2" : named;
    if (tag === "h1") this.titled = true;
    const attrs = this.attributes(tag, given);
    if (attrs === null) return null;
    const children = EMPTY_TAGS.has(tag) ? [] : this.children(source.childNodes, tag, depth + 1);
    return { tag, ...(Object.keys(attrs).length > 0 ? { attrs } : {}), ...(children.length > 0 ? { children } : {}) };
  }

  /** The attributes kept, or null when the element is nothing without one that was refused (a picture with no file). */
  private attributes(tag: PageTag, given: ReadonlyMap<string, string>): Record<string, string> | null {
    const attrs: Record<string, string> = {};
    for (const [name, value] of given) {
      if (name === "class") {
        const names = value.split(/\s+/).flatMap((each) => pageName(each) ?? []);
        if (names.length > 0) attrs.class = [...new Set(names)].join(" ");
      } else if (name === "id") {
        const safe = pageName(value);
        if (safe) attrs.id = safe;
      } else if (name === "dir" && /^(ltr|rtl|auto)$/i.test(value)) attrs.dir = value.toLowerCase();
      else if (name === "lang" && /^(en|ar)$/i.test(value)) attrs.lang = value.toLowerCase();
      else if (tag === "a" && name === "href") {
        const href = this.address(value);
        if (href) attrs.href = href;
        else this.drop("link", value);
      } else if ((tag === "td" || tag === "th") && (name === "colspan" || name === "rowspan") && SMALL_NUMBER.test(value)) attrs[name] = value;
      else if (tag === "th" && name === "scope" && /^(row|col)$/.test(value)) attrs.scope = value;
      else if (tag === "img" && (name === "data-file" || name === "alt" || name === "src")) continue;
      else this.drop("attribute", name);
    }
    if (tag !== "img") return attrs;
    const file = given.get("data-file") ?? "";
    if (!UUID.test(file)) {
      this.drop("picture", given.get("src") ?? "");
      return null;
    }
    this.pictures += 1;
    if (this.pictures > PAGE_BOUNDS.pictures) throw new Refused("too_many_pictures");
    return { ...attrs, file: file.toLowerCase(), alt: (given.get("alt") ?? "").trim().slice(0, PAGE_BOUNDS.alt) };
  }

  /** The store's own paths, a place in this page, or a safe address (plan 10 shared rules, "Links in content"). */
  private address(value: string): string | null {
    const href = value.trim();
    if (href.startsWith("#")) {
      const name = pageName(href.slice(1));
      return name && `#${name}`;
    }
    // A backslash after the first slash is another host to a browser.
    return isRichLink(href) && !href.includes("\\") ? href : null;
  }

  private block(given: ReadonlyMap<string, string>): PageBlock | null {
    const kind = given.get("data-block") ?? "";
    const part = (name: string) => given.get(`data-${name}`);
    const asked: Record<string, unknown> = { block: kind };
    if (kind === "product" || kind === "buy") asked.product = part("product");
    if (kind === "products") Object.assign(asked, { category: part("category") || null, count: Number(part("count") ?? 4) });
    if (kind === "discount") asked.discount = part("discount");
    // One of the workspace's own videos, by its file's id, or another host's by its id there: a block with a file is never read as the other.
    if (kind === "video") Object.assign(asked, part("file") !== undefined ? { file: part("file")!.trim().toLowerCase() } : { host: part("host"), video: part("video") });
    const read = pageBlockSchema.safeParse(asked);
    if (!read.success) {
      this.drop("block", kind);
      return null;
    }
    this.blocks += 1;
    if (this.blocks > PAGE_BOUNDS.blocks) throw new Refused("too_many_blocks");
    return read.data;
  }
}

const escaped = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const written = (attrs: Record<string, string>): string => Object.entries(attrs).map(([name, value]) => ` ${name}="${escaped(value)}"`).join("");

/** A stored page as the page editor opens it. Cleaned again, it is the same page. */
export function pageHtml(tree: readonly PageNode[]): string {
  return tree
    .map((node) => {
      if (typeof node === "string") return escaped(node);
      if (isPageBlock(node)) {
        const parts = Object.entries(node).filter(([, value]) => value !== null);
        return `<div${written(Object.fromEntries(parts.map(([name, value]) => [`data-${name}`, String(value)])))}></div>`;
      }
      const { file, ...attrs } = node.attrs ?? {};
      const open = `<${node.tag}${written({ ...attrs, ...(file ? { "data-file": file } : {}) })}>`;
      return EMPTY_TAGS.has(node.tag) ? open : `${open}${pageHtml(node.children ?? [])}</${node.tag}>`;
    })
    .join("");
}
