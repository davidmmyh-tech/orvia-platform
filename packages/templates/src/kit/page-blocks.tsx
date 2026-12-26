import type { ReactElement } from "react";
import type { ProductCardView } from "./catalog.ts";
import { LIVE_BLOCK } from "./custom-page-css.ts";
import { StoreVideo } from "./motion/store-video.tsx";
import { CustomPage } from "./page-view.tsx";
import { ButtonLink } from "./parts.tsx";
import type { PageBlockView, ViewProps } from "./view-types.ts";

/** How a template draws its products: the cards a custom page's live blocks are drawn with. */
export interface ProductDrawing {
  Card: (props: { card: ProductCardView }) => ReactElement;
  Grid: (props: { items: ProductCardView[] }) => ReactElement;
}

/**
 * A custom page (docs/features/sites/custom-pages.md) in a template's look: its style sheet, its
 * own cards and the store's buttons. Every template draws one with this.
 */
export function customPageView({ custom, text, address, picture }: Pick<ViewProps<unknown>, "custom" | "text" | "address" | "picture">, css: string, { Card, Grid }: ProductDrawing): ReactElement | null {
  if (!custom) return null;
  const Drawn = ({ view }: { view: PageBlockView }) => {
    if (view.block === "product")
      return (
        <ul className="max-w-xs list-none p-0">
          <Card card={view.card} />
        </ul>
      );
    if (view.block === "products") return view.items.length > 0 ? <Grid items={view.items} /> : null;
    if (view.block === "buy") return <ButtonLink href={view.href}>{view.available ? text("page.buy") : text("product.outOfStock")}</ButtonLink>;
    if (view.block === "chat") return <ButtonLink href={view.href} tone="outline">{text("page.chat")}</ButtonLink>;
    if (view.block === "discount")
      return (
        <div className="space-y-2 rounded-store border border-s-line bg-s-soft p-6 text-center">
          <p className={`font-s-heading text-2xl font-semibold ${view.state === "over" ? "text-s-muted line-through" : ""}`}>{view.title}</p>
          {view.state === "active" && view.code && (
            <p>
              <span dir="ltr" className="inline-block rounded-store border border-dashed border-s-ink px-4 py-1.5 font-semibold tracking-wide">
                {view.code}
              </span>
            </p>
          )}
          {view.state !== "active" && <p className="font-medium">{text(view.state === "over" ? "page.offerOver" : "page.offerSoon")}</p>}
          {view.state === "active" && view.lines.map((line, index) => <p key={index} className="text-sm text-s-muted">{line}</p>)}
        </div>
      );
    // One of the store's own videos: something to watch, so it has the browser's controls and waits for the visitor.
    if ("video" in view) return <StoreVideo video={view.video} label={text("video.label")} playLabel={text("video.play")} soundLabels={{ on: text("video.unmute"), off: text("video.mute") }} controls className="rounded-store" />;
    // Loaded only once it is opened: a lazy frame inside a closed `details` asks its host for nothing.
    return (
      <details className="group overflow-hidden rounded-store border border-s-line bg-s-soft p-0">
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
  // A button sits in its line; the rest are boxes of their own.
  const Block = ({ view }: { view: PageBlockView }) => {
    const Box = view.block === "buy" || view.block === "chat" ? "span" : "div";
    return (
      <Box className={LIVE_BLOCK}>
        <Drawn view={view} />
      </Box>
    );
  };
  return <CustomPage page={custom} css={css} Block={Block} address={address} picture={picture} />;
}
