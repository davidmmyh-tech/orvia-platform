/**
 * Formatted text a merchant writes (a product's sections): a checked tree, never HTML. The
 * editor writes it, the API checks it with `readRichText` before storing it, and a store's page
 * draws it from the tree with the store's own fonts and colours. Nothing in it can run a script:
 * there is no node for one, a link is `https`, `mailto`, `tel` or a path of the store, and a
 * picture is a file's id. The shape is the one ProseMirror editors write (`type`, `content`,
 * `text`, `marks`, `attrs`), so an editor's document is checked as it is.
 */
export const RICH_TEXT_BOUNDS = {
  /** Letters in one document, spaces included. */
  characters: 20_000,
  nodes: 600,
  depth: 8,
  tableColumns: 8,
  tableRows: 40,
  pictures: 12,
  alt: 160,
  href: 500,
} as const;

/** What a merchant may use (owner, 2026-12-19): structure only, no colour or size of their own. */
export const RICH_TEXT_MARKS = ["bold", "italic", "link"] as const;
export const RICH_TEXT_HEADINGS = [2, 3] as const;

export type RichMark = { type: "bold" } | { type: "italic" } | { type: "link"; attrs: { href: string } };
export interface RichTextNode {
  type: "text";
  text: string;
  marks?: RichMark[];
}
export type RichInline = RichTextNode | { type: "hardBreak" };
export type RichBlock =
  | { type: "paragraph"; content?: RichInline[] }
  | { type: "heading"; attrs: { level: 2 | 3 }; content?: RichInline[] }
  | { type: "bulletList" | "orderedList"; content: Array<{ type: "listItem"; content: RichBlock[] }> }
  | { type: "table"; content: Array<{ type: "tableRow"; content: Array<{ type: "tableHeader" | "tableCell"; content: RichBlock[] }> }> }
  | { type: "image"; attrs: { fileId: string; alt: string } };
export interface RichText {
  type: "doc";
  content: RichBlock[];
}

export const RICH_TEXT_RULES = ["not_a_document", "unknown_node", "unknown_mark", "bad_link", "bad_picture", "bad_table", "too_deep", "too_long", "too_many_nodes", "too_many_pictures"] as const;
export type RichTextRule = (typeof RICH_TEXT_RULES)[number];

const SAFE_LINK = /^(https:\/\/[^\s]+|mailto:[^\s]+|tel:[+\d][\d\s()-]*|\/[^\s/][^\s]*|\/)$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A link a merchant's text may carry (plan 10 shared rules, "Links in content"). */
export const isRichLink = (href: string): boolean => href.length <= RICH_TEXT_BOUNDS.href && SAFE_LINK.test(href) && !href.startsWith("//");

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

class Refused extends Error {
  constructor(readonly rule: RichTextRule) {
    super(rule);
  }
}

/**
 * The document as it may be stored, or why not. What is returned is built here, key by key: an
 * attribute or a key this file does not name is not carried over, whatever was sent.
 */
export function readRichText(value: unknown): { doc: RichText } | { rule: RichTextRule } {
  const count = { nodes: 0, characters: 0, pictures: 0 };
  const node = (): void => {
    count.nodes += 1;
    if (count.nodes > RICH_TEXT_BOUNDS.nodes) throw new Refused("too_many_nodes");
  };

  const inline = (raw: unknown): RichInline => {
    node();
    if (!isRecord(raw)) throw new Refused("unknown_node");
    if (raw.type === "hardBreak") return { type: "hardBreak" };
    if (raw.type !== "text" || typeof raw.text !== "string" || raw.text === "") throw new Refused("unknown_node");
    count.characters += raw.text.length;
    if (count.characters > RICH_TEXT_BOUNDS.characters) throw new Refused("too_long");
    const marks = list(raw.marks).map((mark): RichMark => {
      if (!isRecord(mark)) throw new Refused("unknown_mark");
      if (mark.type === "bold" || mark.type === "italic") return { type: mark.type };
      if (mark.type !== "link") throw new Refused("unknown_mark");
      const href = isRecord(mark.attrs) && typeof mark.attrs.href === "string" ? mark.attrs.href.trim() : "";
      if (!isRichLink(href)) throw new Refused("bad_link");
      return { type: "link", attrs: { href } };
    });
    return marks.length > 0 ? { type: "text", text: raw.text, marks } : { type: "text", text: raw.text };
  };

  const blocks = (raw: unknown, depth: number): RichBlock[] => list(raw).map((one) => block(one, depth));
  const block = (raw: unknown, depth: number): RichBlock => {
    node();
    if (depth > RICH_TEXT_BOUNDS.depth) throw new Refused("too_deep");
    if (!isRecord(raw)) throw new Refused("unknown_node");
    switch (raw.type) {
      case "paragraph": {
        const content = list(raw.content).map(inline);
        return content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" };
      }
      case "heading": {
        const level = isRecord(raw.attrs) ? raw.attrs.level : undefined;
        if (level !== 2 && level !== 3) throw new Refused("unknown_node");
        return { type: "heading", attrs: { level }, content: list(raw.content).map(inline) };
      }
      case "bulletList":
      case "orderedList": {
        const items = list(raw.content).map((item) => {
          node();
          if (!isRecord(item) || item.type !== "listItem") throw new Refused("unknown_node");
          return { type: "listItem" as const, content: blocks(item.content, depth + 1) };
        });
        if (items.length === 0) throw new Refused("unknown_node");
        return { type: raw.type, content: items };
      }
      case "table": {
        const rows = list(raw.content).map((row) => {
          node();
          if (!isRecord(row) || row.type !== "tableRow") throw new Refused("bad_table");
          const cells = list(row.content).map((cell) => {
            node();
            if (!isRecord(cell) || (cell.type !== "tableHeader" && cell.type !== "tableCell")) throw new Refused("bad_table");
            const type: "tableHeader" | "tableCell" = cell.type;
            return { type, content: blocks(cell.content, depth + 1) };
          });
          if (cells.length === 0 || cells.length > RICH_TEXT_BOUNDS.tableColumns) throw new Refused("bad_table");
          return { type: "tableRow" as const, content: cells };
        });
        // Every row as wide as the first: a table with a ragged edge is not drawn the same everywhere.
        if (rows.length === 0 || rows.length > RICH_TEXT_BOUNDS.tableRows || rows.some((row) => row.content.length !== rows[0]!.content.length)) throw new Refused("bad_table");
        return { type: "table", content: rows };
      }
      case "image": {
        const attrs = isRecord(raw.attrs) ? raw.attrs : {};
        if (typeof attrs.fileId !== "string" || !UUID.test(attrs.fileId)) throw new Refused("bad_picture");
        count.pictures += 1;
        if (count.pictures > RICH_TEXT_BOUNDS.pictures) throw new Refused("too_many_pictures");
        return { type: "image", attrs: { fileId: attrs.fileId.toLowerCase(), alt: typeof attrs.alt === "string" ? attrs.alt.trim().slice(0, RICH_TEXT_BOUNDS.alt) : "" } };
      }
      default:
        throw new Refused("unknown_node");
    }
  };

  if (!isRecord(value) || value.type !== "doc" || !Array.isArray(value.content)) return { rule: "not_a_document" };
  try {
    return { doc: { type: "doc", content: blocks(value.content, 1) } };
  } catch (error) {
    if (error instanceof Refused) return { rule: error.rule };
    throw error;
  }
}

/** A stored document as it may be drawn: read again, so a row nobody can read is an empty document, never an error on a page. */
export function richTextOf(value: unknown): RichText | null {
  const read = readRichText(value);
  return "doc" in read && !isEmptyRichText(read.doc) ? read.doc : null;
}

const walk = (blocks: readonly RichBlock[], visit: (block: RichBlock) => void): void => {
  for (const block of blocks) {
    visit(block);
    if (block.type === "bulletList" || block.type === "orderedList") for (const item of block.content) walk(item.content, visit);
    if (block.type === "table") for (const row of block.content) for (const cell of row.content) walk(cell.content, visit);
  }
};

/** The files a document shows, each once. */
export function picturesInRichText(doc: RichText): string[] {
  const ids = new Set<string>();
  walk(doc.content, (block) => {
    if (block.type === "image") ids.add(block.attrs.fileId);
  });
  return [...ids];
}

/** Nothing a shopper would see: no letter and no picture. */
export function isEmptyRichText(doc: RichText): boolean {
  let seen = false;
  walk(doc.content, (block) => {
    if (block.type === "image") seen = true;
    if ((block.type === "paragraph" || block.type === "heading") && (block.content ?? []).some((inline) => inline.type === "text" && inline.text.trim() !== "")) seen = true;
  });
  return !seen;
}
