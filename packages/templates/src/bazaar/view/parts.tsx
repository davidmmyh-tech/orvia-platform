import type { ReactNode } from "react";
import type { ProductCardView, ShelfView } from "../../kit/catalog.ts";
import { Price, QuickAdd } from "../../kit/catalog-parts.tsx";
import { Rail } from "../../kit/motion/rail.tsx";
import { PicturePlaceholder } from "../../kit/parts.tsx";
import type { ShownPicture, ViewProps } from "../../kit/view-types.ts";
import type { BazaarSettings } from "../schema.ts";

/**
 * What Bazaar's pages are made of: a tinted floor with white counters on it, doorways (an arch
 * with a product standing in it) and a striped awning where something is on offer. All of it in
 * the store's own colours, corners and fonts.
 */
export type Props = ViewProps<BazaarSettings>;
export type Text = Props["text"];

/** The width Bazaar's pages keep: wider than the other templates', as there is more on them. */
export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[86rem] px-3 sm:px-6 ${className}`}>{children}</div>;
}

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2";
/** The floor every page stands on. */
export const floor = "flex-1 bg-s-soft";
/** A counter: what holds products or words on the floor. */
export const counter = "rounded-store bg-s-bg";
export const pageTitle = "font-s-heading text-2xl leading-tight font-bold text-balance sm:text-4xl";
export const sectionTitle = "font-s-heading text-xl leading-snug font-bold text-balance sm:text-2xl";
export const button = `inline-flex min-h-12 items-center justify-center rounded-store bg-s-main px-7 font-bold text-s-on-main transition hover:opacity-90 ${ring} focus-visible:outline-s-main`;
/** The button on a block of the main colour. */
export const buttonOnMain = `inline-flex min-h-12 items-center justify-center rounded-store bg-s-on-main px-7 font-bold text-s-main transition hover:opacity-90 ${ring} focus-visible:outline-s-on-main`;
export const quietLink = `inline-flex min-h-11 items-center font-medium text-s-link underline-offset-4 hover:underline ${ring} focus-visible:outline-s-main`;
/** A light tint of the main colour: behind a small mark. */
export const tint = "bg-[color-mix(in_srgb,var(--s-main)_10%,var(--s-bg))]";
/** The top of a doorway. */
export const arch = "rounded-t-full";

/**
 * A striped awning: scallops hanging in two shades of the store's accent. It hangs over what is
 * on offer and over what buys. Decorative.
 */
export function Awning({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none block h-6 bg-[repeating-linear-gradient(to_right,var(--s-accent)_0_1.5rem,color-mix(in_srgb,var(--s-accent)_40%,var(--s-bg))_1.5rem_3rem)] [mask-image:linear-gradient(black,black),radial-gradient(circle_at_50%_0,black_0.72rem,transparent_0.75rem)] [mask-position:0_0,0_0.75rem] [mask-repeat:no-repeat,repeat-x] [mask-size:100%_0.76rem,1.5rem_0.75rem] ${className}`}
    />
  );
}

/** A product's picture whole, never cut: a photo of a product may be any shape. */
export function WholePicture({ picture, alt = "", sizes, eager = false, className = "" }: { picture: ShownPicture; alt?: string; sizes: string; eager?: boolean; className?: string }) {
  return <img src={picture.src} {...(picture.srcSet ? { srcSet: picture.srcSet, sizes } : {})} alt={alt} width={picture.width ?? undefined} height={picture.height ?? undefined} loading={eager ? "eager" : "lazy"} decoding="async" className={`size-full object-contain ${className}`} />;
}

/** How much is off, on a flag in the accent colour. */
export const Saving = ({ children, className = "" }: { children: ReactNode; className?: string }) => <span className={`inline-flex items-center rounded-store bg-s-accent px-2 py-0.5 text-xs font-bold text-s-on-accent tabular-nums ${className}`}>{children}</span>;

/** One product on a counter: its picture whole, its name in two lines at most, its price, and a button that puts it in the cart where there is nothing to choose. */
export function ProductCard({ card, name, text, sizes = "(min-width: 1280px) 14rem, (min-width: 640px) 30vw, 45vw", className = "" }: { card: ProductCardView; name: string; text: Text; sizes?: string; className?: string }) {
  return (
    <li className={`group/card relative flex flex-col ${counter} ring-1 ring-transparent transition-shadow hover:ring-s-line ${className}`}>
      <a href={card.href} className={`flex flex-1 flex-col rounded-store p-2 sm:p-3 ${ring} focus-visible:outline-s-main`}>
        <div className="relative aspect-square overflow-hidden rounded-store">
          {card.picture ? <WholePicture picture={card.picture} alt={card.alt} sizes={sizes} className={`transition-transform duration-300 group-hover/card:scale-[1.03] motion-reduce:transition-none ${card.available ? "" : "opacity-50"}`} /> : <PicturePlaceholder name={card.title || name} />}
          {card.saving && card.available && <Saving className="absolute start-0 top-0">{card.saving}</Saving>}
          {!card.available && <span className="absolute start-0 top-0 rounded-store bg-s-ink px-2 py-0.5 text-xs font-bold text-s-bg">{text("product.outOfStock")}</span>}
        </div>
        <h3 className="mt-2 line-clamp-2 min-h-[2.75em] text-sm leading-[1.375] text-pretty">{card.title}</h3>
        <div className="mt-auto flex min-h-14 flex-col justify-end pe-11 pt-1.5">
          <Price price={card.price} compareAt={card.compareAt} from={card.from} text={text} />
        </div>
      </a>
      <div className="absolute end-2 bottom-2 sm:end-3 sm:bottom-3">
        <QuickAdd card={card} text={text} className={`inline-flex size-10 items-center justify-center rounded-store ${tint} text-s-link transition hover:bg-s-main hover:text-s-on-main ${ring} focus-visible:outline-s-main`}>
          <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="size-5">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </QuickAdd>
      </div>
    </li>
  );
}

/** How many stand side by side on a wide screen: beside a list's board, across the whole page, or the four other products of a product's page. */
const ACROSS = { list: "sm:grid-cols-3 xl:grid-cols-4", page: "sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6", four: "sm:grid-cols-4" };

/** Products side by side, close together. */
export function ProductGrid({ items, name, text, across = "list" }: { items: ProductCardView[]; name: string; text: Text; across?: keyof typeof ACROSS }) {
  return (
    <ul className={`grid grid-cols-2 gap-2 sm:gap-3 ${ACROSS[across]}`}>
      {items.map((card) => (
        <ProductCard key={card.href} card={card} name={name} text={text} />
      ))}
    </ul>
  );
}

/** A section's title with the way to the whole list beside it. */
export function ShelfTitle({ id, title, href, text }: { id: string; title: string; href: string; text: Text }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 id={id} className={sectionTitle}>
        {title}
      </h2>
      <a href={href} aria-label={`${text("catalog.more")}: ${title}`} className={`${quietLink} shrink-0 text-sm`}>
        {text("catalog.more")}
      </a>
    </div>
  );
}

/** One shelf: its products in a row that goes on past the edge. */
export function ShelfRow({ shelf, name, text }: { shelf: ShelfView; name: string; text: Text }) {
  // Five fill the page; more go on past its edge, six across on a wide one.
  const across = shelf.items.length > 5 ? "xl:w-[calc((100%-3.75rem)/6)]" : "";
  return (
    <Rail
      label={shelf.label}
      words={{ back: text("catalog.pages.previous"), on: text("catalog.pages.next") }}
      className="flex snap-x gap-2 overflow-x-auto [scrollbar-width:none] sm:gap-3"
      buttonClassName={`hidden size-11 items-center justify-center rounded-full bg-s-ink text-s-bg transition hover:opacity-85 [@media(hover:hover)]:inline-flex ${ring} focus-visible:outline-s-main`}
    >
      {shelf.items.map((card) => (
        <ProductCard key={card.href} card={card} name={name} text={text} className={`w-[42%] shrink-0 snap-start sm:w-[29%] lg:w-[calc((100%-3rem)/5)] ${across}`} />
      ))}
    </Rail>
  );
}
