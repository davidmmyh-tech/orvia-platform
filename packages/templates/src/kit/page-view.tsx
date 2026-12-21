/**
 * Draws a custom page's tree (docs/features/sites/custom-pages.md) element by element, inside a box
 * nothing in it can leave. Only what `page-tree.ts` lists is drawn, whatever is stored: an element,
 * an attribute or a block this file does not know is left out. The live blocks are the template's.
 */
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { directionOf } from "./localized.ts";
import { isPageBlock, isPageTag, PAGE_SCOPE, pageBlockKey, type PageNode } from "./page-tree.ts";
import type { CustomPageView, PageBlockView, ShownPicture } from "./view-types.ts";

/**
 * The box: the page's own styles place things inside it and never over the header, the footer or
 * the platform's links, whatever they say. Written on the element, where a style sheet cannot win.
 */
const BOX: CSSProperties = { position: "relative", isolation: "isolate", overflow: "clip", contain: "layout paint" };

interface Tools {
  address: (path: string) => string;
  picture: (fileId: string | null) => ShownPicture | null;
}

function attributesOf(tag: string, attrs: Record<string, string>, { address }: Tools): Record<string, unknown> {
  const { class: className, id, dir, lang, href, colspan, rowspan, scope } = attrs;
  const link = tag === "a" && href ? (href.startsWith("/") ? { href: address(href) } : href.startsWith("https://") ? { href, target: "_blank", rel: "noopener noreferrer" } : /^(#|mailto:|tel:)/i.test(href) ? { href } : {}) : {};
  return { className, id, dir, lang, ...link, ...(tag === "td" || tag === "th" ? { colSpan: colspan ? Number(colspan) : undefined, rowSpan: rowspan ? Number(rowspan) : undefined } : {}), ...(tag === "th" ? { scope } : {}) };
}

export function CustomPage({ page, css, Block, ...tools }: { page: CustomPageView; /** The template's own look for custom pages. */ css: string; Block: (props: { view: PageBlockView }) => ReactElement | null } & Tools) {
  let pictures = 0;
  const draw = (nodes: readonly PageNode[]): ReactNode[] =>
    nodes.map((node, index) => {
      if (typeof node === "string") return node;
      if (isPageBlock(node)) {
        const view = page.blocks[pageBlockKey(node)];
        return view ? <Block key={index} view={view} /> : null;
      }
      if (!isPageTag(node.tag)) return null;
      const attrs = node.attrs ?? {};
      if (node.tag === "img") {
        const shown = tools.picture(attrs.file ?? null);
        pictures += 1;
        return shown ? <img key={index} className={attrs.class} id={attrs.id} src={shown.src} {...(shown.srcSet ? { srcSet: shown.srcSet, sizes: "(min-width: 1024px) 50vw, 100vw" } : {})} alt={attrs.alt ?? ""} width={shown.width ?? undefined} height={shown.height ?? undefined} loading={pictures === 1 ? "eager" : "lazy"} decoding="async" /> : null;
      }
      const Tag = node.tag;
      const given = attributesOf(node.tag, attrs, tools);
      if (Tag === "br" || Tag === "hr") return <Tag key={index} {...given} />;
      return (
        <Tag key={index} {...given}>
          {node.children && node.children.length > 0 ? draw(node.children) : null}
        </Tag>
      );
    });
  const hasTitle = (nodes: readonly PageNode[]): boolean => nodes.some((node) => typeof node !== "string" && !isPageBlock(node) && (node.tag === "h1" || hasTitle(node.children ?? [])));
  return (
    <div style={BOX}>
      {/* Both sheets are ours: the template's, and the page's as the API's cleaner wrote it. A sheet that could end its element is not written. */}
      <style dangerouslySetInnerHTML={{ __html: css }} />
      {!page.css.includes("<") && <style dangerouslySetInnerHTML={{ __html: page.css }} />}
      <div className={PAGE_SCOPE} lang={page.language} dir={directionOf(page.language)}>
        {!hasTitle(page.tree) && <h1 className="sr-only">{page.title}</h1>}
        {draw(page.tree)}
      </div>
    </div>
  );
}
