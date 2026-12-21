/**
 * A custom page's style sheet made safe (docs/features/sites/custom-pages.md). Read into a syntax
 * tree and written again from it, keeping only what is listed here: a property, a function or a
 * selector this file does not name is dropped, whatever it does. Every rule is put under the page's
 * own element and every class is renamed, so a page can restyle nothing around it. Sides are
 * written as start and end, so one sheet serves both directions. Pure.
 */
import { PAGE_NAME_PREFIX, PAGE_SCOPE, isPageTag } from "@orvistra/templates";
import * as csstree from "css-tree";

const words = (list: string): ReadonlySet<string> => new Set(list.trim().split(/\s+/));

const PROPERTIES = words(`
  display flex flex-direction flex-wrap flex-flow flex-grow flex-shrink flex-basis order gap row-gap column-gap
  grid-template-columns grid-template-rows grid-auto-flow grid-auto-rows grid-auto-columns grid-column grid-row grid-column-start grid-column-end grid-row-start grid-row-end
  align-items align-content align-self justify-content justify-items justify-self place-items place-content place-self
  width min-width max-width height min-height max-height inline-size min-inline-size max-inline-size block-size min-block-size max-block-size aspect-ratio box-sizing object-fit object-position
  margin margin-block margin-block-start margin-block-end margin-inline margin-inline-start margin-inline-end
  padding padding-block padding-block-start padding-block-end padding-inline padding-inline-start padding-inline-end
  position inset inset-block inset-block-start inset-block-end inset-inline inset-inline-start inset-inline-end z-index overflow overflow-x overflow-y
  color background background-color background-image background-size background-position background-repeat opacity
  border border-width border-style border-color border-block border-block-start border-block-end border-inline border-inline-start border-inline-end
  border-radius border-start-start-radius border-start-end-radius border-end-start-radius border-end-end-radius border-collapse border-spacing box-shadow
  font-family font-size font-weight font-style line-height letter-spacing text-align text-decoration text-decoration-color text-transform text-wrap text-shadow white-space overflow-wrap word-break hyphens vertical-align
  list-style list-style-type list-style-position columns column-count column-width column-rule
  transform transform-origin transition cursor content float clear table-layout caption-side
`);

/** A side by its place in the reading direction: left is the start only in English. */
const LOGICAL: Readonly<Record<string, string>> = {
  left: "inset-inline-start",
  right: "inset-inline-end",
  top: "inset-block-start",
  bottom: "inset-block-end",
  "margin-left": "margin-inline-start",
  "margin-right": "margin-inline-end",
  "margin-top": "margin-block-start",
  "margin-bottom": "margin-block-end",
  "padding-left": "padding-inline-start",
  "padding-right": "padding-inline-end",
  "padding-top": "padding-block-start",
  "padding-bottom": "padding-block-end",
  "border-left": "border-inline-start",
  "border-right": "border-inline-end",
  "border-top": "border-block-start",
  "border-bottom": "border-block-end",
  "border-top-left-radius": "border-start-start-radius",
  "border-top-right-radius": "border-start-end-radius",
  "border-bottom-left-radius": "border-end-start-radius",
  "border-bottom-right-radius": "border-end-end-radius",
};
const SIDED_VALUES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "text-align": { left: "start", right: "end" },
  float: { left: "inline-start", right: "inline-end" },
  clear: { left: "inline-start", right: "inline-end" },
};

const FUNCTIONS = words("var calc min max clamp color-mix linear-gradient radial-gradient repeat minmax fit-content translate translatex translatey scale scalex scaley rotate cubic-bezier");
/** The store's own look, the only colours and fonts a page has: what `themeVars` writes. A tint is `color-mix` of them. */
const VARIABLE = /^--s-[a-z-]+$/;
/** The only values these take: nothing that leaves the page's own box. */
const ONLY: Readonly<Record<string, ReadonlySet<string>>> = { position: words("static relative absolute"), "font-family": words("inherit serif sans-serif monospace") };
const VALUE_NODES: ReadonlySet<string> = new Set(["Value", "Identifier", "Dimension", "Number", "Percentage", "Operator", "Function", "Parentheses", "WhiteSpace"]);

const PSEUDO_CLASSES = words("hover focus focus-visible focus-within active first-child last-child only-child first-of-type last-of-type nth-child nth-of-type nth-last-child empty not");
const PSEUDO_ELEMENTS = words("before after marker first-letter first-line");
const SELECTOR_NODES: ReadonlySet<string> = new Set(["SelectorList", "Selector", "TypeSelector", "ClassSelector", "IdSelector", "Combinator", "PseudoClassSelector", "PseudoElementSelector", "Nth", "AnPlusB", "Identifier"]);
const NAME = /^[A-Za-z_][\w-]{0,63}$/;
const MEDIA = /^[a-z0-9\s():.,-]{1,200}$/i;

/** `red`, `white`…: a colour that is not the store's. `transparent` and `currentcolor` are none. */
const isNamedColour = (name: string): boolean => csstree.lexer.match("<named-color>", name).error === null;

/** A class or an id as a page may have it, or null. The same however often it is asked. */
export const pageName = (name: string): string | null => (NAME.test(name) ? (name.startsWith(PAGE_NAME_PREFIX) ? name : `${PAGE_NAME_PREFIX}${name}`) : null);

export type Dropped = (kind: "rule" | "style", name: string) => void;

/** The sheet as it may be stored and shown. What was left out is told to `dropped`. */
export function cleanPageCss(source: string, dropped: Dropped): string {
  const sheet = csstree.parse(source, { parseCustomProperty: false, onParseError: () => undefined }) as csstree.StyleSheet;
  return rulesOf(sheet.children, dropped, true).join("\n");
}

function rulesOf(nodes: csstree.List<csstree.CssNode>, dropped: Dropped, top: boolean): string[] {
  const kept: string[] = [];
  nodes.forEach((node) => {
    if (node.type === "Rule") {
      const rule = ruleOf(node, dropped);
      if (rule) kept.push(rule);
    } else if (node.type === "Atrule") {
      const media = top && node.name.toLowerCase() === "media" && node.block && node.prelude ? csstree.generate(node.prelude) : null;
      if (media === null || !MEDIA.test(media)) return dropped("rule", `@${node.name.slice(0, 40)}`);
      const inside = rulesOf(node.block!.children, dropped, false);
      if (inside.length > 0) kept.push(`@media ${media}{${inside.join("\n")}}`);
    } else if (node.type !== "Comment" && node.type !== "WhiteSpace") dropped("rule", node.type);
  });
  return kept;
}

function ruleOf(rule: csstree.Rule, dropped: Dropped): string | null {
  if (rule.prelude.type !== "SelectorList") {
    dropped("rule", "unreadable");
    return null;
  }
  const selectors: string[] = [];
  rule.prelude.children.forEach((selector) => {
    const safe = selector.type === "Selector" ? selectorOf(selector) : null;
    if (safe) selectors.push(safe);
    else dropped("rule", csstree.generate(selector).slice(0, 80));
  });
  if (selectors.length === 0) return null;
  const declarations: string[] = [];
  rule.block.children.forEach((node) => {
    const safe = node.type === "Declaration" ? declarationOf(node) : null;
    if (safe) declarations.push(safe);
    else if (node.type === "Declaration") dropped("style", node.property.slice(0, 40));
    else if (node.type !== "Comment") dropped("rule", node.type);
  });
  return declarations.length > 0 ? `${selectors.join(",")}{${declarations.join(";")}}` : null;
}

/** One selector under the page's own element, its names the page's own. Null when any part of it is not listed. */
function selectorOf(selector: csstree.Selector): string | null {
  // A sheet that was cleaned before starts with the page's element already.
  const [first, second] = selector.children.toArray();
  if (first?.type === "ClassSelector" && first.name === PAGE_SCOPE) {
    if (second?.type !== "Combinator" || second.name !== " ") return null;
    selector.children.shift();
    selector.children.shift();
  }
  if (selector.children.isEmpty || selector.children.first?.type === "Combinator") return null;
  let safe = true;
  csstree.walk(selector, (node) => {
    if (!SELECTOR_NODES.has(node.type)) safe = false;
    else if (node.type === "TypeSelector") safe &&= node.name === "*" || isPageTag(node.name.toLowerCase());
    else if (node.type === "PseudoClassSelector") safe &&= PSEUDO_CLASSES.has(node.name.toLowerCase());
    else if (node.type === "PseudoElementSelector") safe &&= PSEUDO_ELEMENTS.has(node.name.toLowerCase()) && node.children === null;
    else if (node.type === "Combinator") safe &&= [" ", ">", "+", "~"].includes(node.name);
    else if (node.type === "ClassSelector" || node.type === "IdSelector") {
      const name = pageName(node.name);
      if (name) node.name = name;
      else safe = false;
    }
  });
  const written = safe ? csstree.generate(selector) : "";
  return written && !/[<\\]/.test(written) ? `.${PAGE_SCOPE} ${written}` : null;
}

function declarationOf(declaration: csstree.Declaration): string | null {
  const asked = declaration.property.toLowerCase();
  const property = Object.hasOwn(LOGICAL, asked) ? LOGICAL[asked]! : asked;
  // A value the parser could not read is `Raw`: never carried over.
  if (!PROPERTIES.has(property) || declaration.value.type !== "Value") return null;
  let safe = true;
  let variables = 0;
  csstree.walk(declaration.value, (node) => {
    if (node.type === "String") safe &&= property === "content";
    else if (!VALUE_NODES.has(node.type)) safe = false;
    else if (node.type === "Identifier") safe &&= !isNamedColour(node.name);
    else if (node.type === "Function") {
      safe &&= FUNCTIONS.has(node.name.toLowerCase());
      if (node.name.toLowerCase() === "var") {
        const [name, ...fallback] = node.children.toArray();
        safe &&= name?.type === "Identifier" && VARIABLE.test(name.name) && fallback.length === 0;
        variables += 1;
      }
    }
  });
  if (!safe) return null;
  const written = csstree.generate(declaration.value);
  // The last word: nothing that could end the style element or hide a name in an escape.
  if (/[<\\]/.test(written)) return null;
  const only = ONLY[property];
  if (only && !only.has(written.toLowerCase()) && !(property === "font-family" && variables === 1 && /^var\(--s-font-[a-z]+\)$/.test(written))) return null;
  return `${property}:${SIDED_VALUES[property]?.[written.toLowerCase()] ?? written}`;
}
