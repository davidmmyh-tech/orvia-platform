/** What the canvas's own document needs to look like the store (sites/custom-pages.md): the store's look, its template's sheet and its fonts. */
import { type ResolvedTheme, themeVars } from "@orvistra/templates";

/** What every store page starts from (the sites app's reset), under the template's sheet. */
const RESET = `@layer reset,components;@layer reset{*,::before,::after{box-sizing:border-box;margin:0;padding:0;border:0 solid}h1,h2,h3,h4{font-size:inherit;font-weight:inherit}ol,ul{list-style:none}a{color:inherit;text-decoration:inherit}b,strong{font-weight:bolder}img,video{display:block;max-width:100%;height:auto}}`;

/** The canvas's marks around what is pointed at and chosen, in the dashboard's own colour. */
const marks = (color: string): string =>
  `.gjs-hovered,.gjs-comp-selected:not(.gjs-selected){outline:1px dashed ${color}!important;outline-offset:-1px}.gjs-selected{outline:2px solid ${color}!important;outline-offset:-2px}[contenteditable=true]{cursor:text}.custom-page{min-height:100vh}.custom-page [data-block]{cursor:pointer}`;

/** `@font-face` rules of these families as this page already has them, with their files' whole addresses: a frame has none of its own. */
export function fontFaces(
  families: ReadonlyArray<string | null>,
  sheets: Iterable<CSSStyleSheet> = document.styleSheets,
): string {
  const found: string[] = [];
  for (const sheet of sheets) {
    let rules: CSSRule[];
    try {
      rules = [...sheet.cssRules];
    } catch {
      continue; // Another origin's sheet cannot be read, and holds none of ours.
    }
    const base = sheet.href ?? document.baseURI;
    for (const rule of rules) {
      if (!rule.cssText.startsWith("@font-face")) continue;
      const family = (rule as CSSFontFaceRule).style
        .getPropertyValue("font-family")
        .replace(/["']/g, "");
      if (families.includes(family))
        found.push(
          rule.cssText.replace(
            /url\(["']?([^"')]+)["']?\)/g,
            (_, address: string) => `url("${new URL(address, base).href}")`,
          ),
        );
    }
  }
  return found.join("\n");
}

export function canvasCss(theme: ResolvedTheme, templateCss: string, markColor: string): string {
  const vars = Object.entries(themeVars(theme))
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  return `${fontFaces([theme.headingFont, theme.bodyFont])}\n:root{${vars}}\n${RESET}\n${templateCss}\n${marks(markColor)}`;
}
