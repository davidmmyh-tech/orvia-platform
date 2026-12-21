import { CustomPage } from "../../kit/page-view.tsx";
import type { PageBlockView, ViewProps } from "../../kit/view-types.ts";
import { ESSENTIAL_PAGE_CSS } from "../custom-page.ts";
import type { EssentialSettings } from "../schema.ts";
import { ProductCard, ProductGrid } from "./catalog.tsx";
import { ButtonLink } from "./parts.tsx";

/** A custom page (docs/features/sites/custom-pages.md) in Essential's look: its live blocks are the store's own cards and buttons. */
export function Custom({ custom, facts, text, address, picture }: ViewProps<EssentialSettings>) {
  if (!custom) return null;
  const Block = ({ view }: { view: PageBlockView }) => {
    if (view.block === "product")
      return (
        <ul className="max-w-xs list-none p-0">
          <ProductCard card={view.card} name={facts.name} text={text} />
        </ul>
      );
    if (view.block === "products") return view.items.length > 0 ? <ProductGrid items={view.items} name={facts.name} text={text} /> : null;
    if (view.block === "buy") return <ButtonLink href={view.href}>{view.available ? text("page.buy") : text("product.outOfStock")}</ButtonLink>;
    if (view.block === "chat") return <ButtonLink href={view.href} tone="outline">{text("page.chat")}</ButtonLink>;
    if (view.block === "discount")
      return (
        <div className="space-y-2 rounded-s border border-s-line bg-s-soft p-6 text-center">
          <p className={`font-s-heading text-2xl font-semibold ${view.state === "over" ? "text-s-muted line-through" : ""}`}>{view.title}</p>
          {view.state === "active" && view.code && (
            <p>
              <span dir="ltr" className="inline-block rounded-s border border-dashed border-s-ink px-4 py-1.5 font-semibold tracking-wide">
                {view.code}
              </span>
            </p>
          )}
          {view.state !== "active" && <p className="font-medium">{text(view.state === "over" ? "page.offerOver" : "page.offerSoon")}</p>}
          {view.state === "active" && view.lines.map((line, index) => <p key={index} className="text-sm text-s-muted">{line}</p>)}
        </div>
      );
    // Loaded only once it is opened: a lazy frame inside a closed `details` asks its host for nothing.
    return (
      <details className="group overflow-hidden rounded-s border border-s-line bg-s-soft p-0">
        <summary className="flex min-h-14 list-none items-center justify-center gap-3 px-6 py-4 text-center font-semibold">
          <span aria-hidden className="inline-flex size-9 items-center justify-center rounded-full bg-s-main text-s-on-main group-open:hidden">
            <svg viewBox="0 0 12 12" className="size-3.5 fill-current">
              <path d="M3 1.5v9l7.5-4.5z" />
            </svg>
          </span>
          {text("page.video")}
        </summary>
        <iframe src={view.src} title={text("page.video")} loading="lazy" allow="fullscreen; picture-in-picture" allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" className="block aspect-video w-full border-0" />
      </details>
    );
  };
  return <CustomPage page={custom} css={ESSENTIAL_PAGE_CSS} Block={Block} address={address} picture={picture} />;
}
