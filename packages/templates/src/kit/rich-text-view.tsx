import type { ReactNode } from "react";
import type { RichBlock, RichInline, RichText } from "./rich-text.ts";
import type { ShownPicture } from "./view-types.ts";

/**
 * A formatted document drawn with the store's look (docs/features/commerce/catalog.md, "Formatted
 * sections"): the platform's, used inside a template's page, so every template draws a merchant's
 * formatting the same way and none can let anything else through. Structure only: there is no
 * colour, size or font here that is not the store's theme. A picture that is gone is left out.
 */
interface Draw {
  picture: (fileId: string | null) => ShownPicture | null;
  /** A link's address as this visitor must ask for it: a path of the store gets what comes before it. */
  address: (href: string) => string;
}

const external = (href: string) => (href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {});

function inline(nodes: RichInline[] | undefined, draw: Draw): ReactNode {
  return (nodes ?? []).map((node, index) => {
    if (node.type === "hardBreak") return <br key={index} />;
    let shown: ReactNode = node.text;
    for (const mark of node.marks ?? []) {
      if (mark.type === "bold") shown = <strong className="font-semibold">{shown}</strong>;
      else if (mark.type === "italic") shown = <em>{shown}</em>;
      else {
        const href = mark.attrs.href.startsWith("/") ? draw.address(mark.attrs.href) : mark.attrs.href;
        shown = (
          <a href={href} {...external(href)} className="text-s-link underline underline-offset-4">
            {shown}
          </a>
        );
      }
    }
    return <span key={index}>{shown}</span>;
  });
}

function block(node: RichBlock, key: number, draw: Draw): ReactNode {
  if (node.type === "paragraph") return <p key={key}>{inline(node.content, draw)}</p>;
  if (node.type === "heading") {
    return node.attrs.level === 2 ? (
      <h3 key={key} className="font-s-heading text-xl font-semibold">
        {inline(node.content, draw)}
      </h3>
    ) : (
      <h4 key={key} className="font-s-heading text-lg font-semibold">
        {inline(node.content, draw)}
      </h4>
    );
  }
  if (node.type === "bulletList" || node.type === "orderedList") {
    const items = node.content.map((item, index) => (
      <li key={index} className="space-y-2">
        {item.content.map((child, at) => block(child, at, draw))}
      </li>
    ));
    return node.type === "bulletList" ? (
      <ul key={key} className="list-disc space-y-1 ps-6">
        {items}
      </ul>
    ) : (
      <ol key={key} className="list-decimal space-y-1 ps-6">
        {items}
      </ol>
    );
  }
  if (node.type === "table") {
    return (
      // A wide table scrolls inside its own box; the page never does.
      <div key={key} className="relative overflow-x-auto rounded-store border border-s-line">
        <table className="w-full border-collapse text-start text-sm">
          <tbody>
            {node.content.map((row, at) => (
              <tr key={at} className="border-b border-s-line last:border-b-0">
                {row.content.map((cell, index) =>
                  cell.type === "tableHeader" ? (
                    <th key={index} scope="col" className="bg-s-soft px-4 py-2.5 text-start font-semibold">
                      {cell.content.map((child, inner) => block(child, inner, draw))}
                    </th>
                  ) : (
                    <td key={index} className="px-4 py-2.5 align-top">
                      {cell.content.map((child, inner) => block(child, inner, draw))}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (node.type !== "image") return null;
  const shown = draw.picture(node.attrs.fileId);
  if (!shown) return null;
  return (
    <img
      key={key}
      src={shown.src}
      {...(shown.srcSet ? { srcSet: shown.srcSet, sizes: "(min-width: 1024px) 48rem, 100vw" } : {})}
      alt={node.attrs.alt}
      width={shown.width ?? undefined}
      height={shown.height ?? undefined}
      loading="lazy"
      decoding="async"
      className="h-auto max-w-full rounded-store"
    />
  );
}

export function RichTextView({ content, picture, address, className = "" }: { content: RichText; className?: string } & Draw) {
  return <div className={`space-y-4 ${className}`}>{content.content.map((node, index) => block(node, index, { picture, address }))}</div>;
}
