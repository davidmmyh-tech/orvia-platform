/** A page's style sheet between the API's form and the canvas's (sites/custom-pages.md). Pure. */
import * as csstree from "css-tree";

export interface CanvasRule {
  selectors: string[];
  style: Record<string, string>;
  atRule?: string;
  params?: string;
}

const SCOPE = /^\.custom-page\s+(?=[^\s>+~])/;

/**
 * The sheet as the canvas keeps it. Read here and not by the browser, which loses a shorthand
 * written with a variable (`background: var(--s-main)`). The API puts every rule under the page's
 * own element; the canvas works without that, or a choice made here would be weaker than it.
 */
export function readCanvasCss(css: string): CanvasRule[] {
  const rules: CanvasRule[] = [];
  const read = (nodes: csstree.CssNode[], params?: string): void => {
    for (const node of nodes) {
      if (
        node.type === "Atrule" &&
        node.name === "media" &&
        node.prelude &&
        node.block &&
        params === undefined
      )
        read(node.block.children.toArray(), csstree.generate(node.prelude));
      if (node.type !== "Rule" || node.prelude.type !== "SelectorList") continue;
      const style: Record<string, string> = {};
      for (const part of node.block.children.toArray())
        if (part.type === "Declaration")
          style[part.property] =
            `${csstree.generate(part.value)}${part.important ? " !important" : ""}`;
      const selectors = node.prelude.children
        .toArray()
        .map((selector) => csstree.generate(selector).replace(SCOPE, ""));
      rules.push({
        selectors,
        style,
        ...(params === undefined ? {} : { atRule: "media", params }),
      });
    }
  };
  const sheet = csstree.parse(css, { parseCustomProperty: false });
  if (sheet.type === "StyleSheet") read(sheet.children.toArray());
  return rules;
}
