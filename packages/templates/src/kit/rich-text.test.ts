import { describe, expect, it } from "vitest";
import { isEmptyRichText, isRichLink, picturesInRichText, readRichText, RICH_TEXT_BOUNDS, richTextOf } from "./rich-text.ts";

const FILE = "00000000-0000-4000-8000-0000000000A1";
const text = (value: string, marks?: unknown[]) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const doc = (...content: unknown[]) => ({ type: "doc", content });
const rule = (value: unknown) => {
  const read = readRichText(value);
  return "rule" in read ? read.rule : null;
};

describe("formatted text a merchant writes", () => {
  it("keeps headings, emphasis, lists, links, tables and pictures as they were written", () => {
    const written = doc(
      { type: "heading", attrs: { level: 2 }, content: [text("What makes it special")] },
      p(text("Hand-made, "), text("every piece", [{ type: "bold" }, { type: "italic" }]), { type: "hardBreak" }, text("our policy", [{ type: "link", attrs: { href: "/returns" } }])),
      { type: "bulletList", content: [{ type: "listItem", content: [p(text("One"))] }, { type: "listItem", content: [p(text("Two")), { type: "orderedList", content: [{ type: "listItem", content: [p(text("Inside"))] }] }] }] },
      { type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [p(text("Size"))] }, { type: "tableHeader", content: [p(text("Chest"))] }] }, { type: "tableRow", content: [{ type: "tableCell", content: [p(text("M"))] }, { type: "tableCell", content: [p()] }] }] },
      { type: "image", attrs: { fileId: FILE, alt: "  The front  " } },
    );
    const read = readRichText(written);
    if (!("doc" in read)) throw new Error(read.rule);
    expect(read.doc.content).toHaveLength(5);
    expect(read.doc.content[1]).toEqual(p(text("Hand-made, "), text("every piece", [{ type: "bold" }, { type: "italic" }]), { type: "hardBreak" }, text("our policy", [{ type: "link", attrs: { href: "/returns" } }])));
    expect(read.doc.content[4]).toEqual({ type: "image", attrs: { fileId: FILE.toLowerCase(), alt: "The front" } });
    expect(picturesInRichText(read.doc)).toEqual([FILE.toLowerCase()]);
    expect(isEmptyRichText(read.doc)).toBe(false);
  });

  it("carries over nothing it does not name: no style, no class, no handler, no address of a picture", () => {
    const read = readRichText(doc({ type: "paragraph", attrs: { style: "color:red", class: "x", onclick: "run()" }, content: [{ ...text("Plain"), style: "x", marks: [{ type: "bold", attrs: { style: "x" } }] }] }, { type: "image", attrs: { fileId: FILE, src: "https://elsewhere.example/x.png", onerror: "run()" } }));
    if (!("doc" in read)) throw new Error(read.rule);
    expect(read.doc).toEqual(doc(p(text("Plain", [{ type: "bold" }])), { type: "image", attrs: { fileId: FILE.toLowerCase(), alt: "" } }));
    expect(JSON.stringify(read.doc)).not.toMatch(/style|onclick|onerror|src|class/);
  });

  it("refuses what is no part of it", () => {
    expect(rule("<p>Hello</p>")).toBe("not_a_document");
    expect(rule({ type: "doc" })).toBe("not_a_document");
    expect(rule(doc({ type: "script", content: [text("run()")] }))).toBe("unknown_node");
    expect(rule(doc({ type: "html", html: "<b>x</b>" }))).toBe("unknown_node");
    expect(rule(doc({ type: "heading", attrs: { level: 1 }, content: [text("Big")] }))).toBe("unknown_node");
    expect(rule(doc(p(text("x", [{ type: "textStyle", attrs: { color: "#f00" } }]))))).toBe("unknown_mark");
    expect(rule(doc(p(text("x", [{ type: "underline" }]))))).toBe("unknown_mark");
    expect(rule(doc({ type: "image", attrs: { src: "https://elsewhere.example/x.png" } }))).toBe("bad_picture");
    expect(rule(doc({ type: "bulletList", content: [] }))).toBe("unknown_node");
  });

  it("takes only a link that is https, mail, a phone or a path of the store", () => {
    for (const href of ["https://example.com/a?b=1", "mailto:hello@example.test", "tel:+20 100 000 0000", "/", "/about", "/ar/returns"]) expect(isRichLink(href), href).toBe(true);
    for (const href of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "http://example.com", "data:text/html,x", "//evil.example", "about", "https://a b", " ", ""]) expect(isRichLink(href), href).toBe(false);
    expect(rule(doc(p(text("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))))).toBe("bad_link");
    expect(rule(doc(p(text("x", [{ type: "link" }]))))).toBe("bad_link");
  });

  it("keeps a document inside its bounds", () => {
    expect(rule(doc(p(text("a".repeat(RICH_TEXT_BOUNDS.characters + 1)))))).toBe("too_long");
    expect(rule(doc(...Array.from({ length: RICH_TEXT_BOUNDS.nodes }, () => p())))).toBeNull();
    expect(rule(doc(...Array.from({ length: RICH_TEXT_BOUNDS.nodes + 1 }, () => p())))).toBe("too_many_nodes");
    expect(rule(doc(...Array.from({ length: RICH_TEXT_BOUNDS.pictures + 1 }, () => ({ type: "image", attrs: { fileId: FILE } }))))).toBe("too_many_pictures");
    const nested = (depth: number): unknown => (depth === 0 ? p(text("x")) : { type: "bulletList", content: [{ type: "listItem", content: [nested(depth - 1)] }] });
    expect(rule(doc(nested(RICH_TEXT_BOUNDS.depth - 1)))).toBeNull();
    expect(rule(doc(nested(RICH_TEXT_BOUNDS.depth)))).toBe("too_deep");
    const row = (cells: number) => ({ type: "tableRow", content: Array.from({ length: cells }, () => ({ type: "tableCell", content: [p()] })) });
    expect(rule(doc({ type: "table", content: [row(2), row(3)] }))).toBe("bad_table");
    expect(rule(doc({ type: "table", content: [row(RICH_TEXT_BOUNDS.tableColumns + 1)] }))).toBe("bad_table");
    expect(rule(doc({ type: "table", content: [] }))).toBe("bad_table");
    expect(rule(doc({ type: "table", content: [{ type: "paragraph" }] }))).toBe("bad_table");
  });

  it("knows a document with nothing to see, and reads a stored one nobody can read as none", () => {
    const empty = readRichText(doc(p(), p(text("   ")), { type: "heading", attrs: { level: 2 } }));
    if (!("doc" in empty)) throw new Error(empty.rule);
    expect(isEmptyRichText(empty.doc)).toBe(true);
    expect(richTextOf(doc(p()))).toBeNull();
    expect(richTextOf({ nonsense: true })).toBeNull();
    expect(richTextOf(null)).toBeNull();
    expect(richTextOf(doc(p(text("Seen"))))).toEqual(doc(p(text("Seen"))));
  });
});
