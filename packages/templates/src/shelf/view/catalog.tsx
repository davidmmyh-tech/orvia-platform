import type { ProductCardView } from "../../kit/catalog.ts";
import { BuyBox, EmptyList, ListFilters, ListLinks, ListPages, listTitle, Options, Price, SearchForm, Share, Specs } from "../../kit/catalog-parts.tsx";
import { Paragraphs, Picture, PicturePlaceholder } from "../../kit/parts.tsx";
import { RichTextView } from "../../kit/rich-text-view.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import type { ShelfSettings } from "../schema.ts";
import { Container } from "./chrome.tsx";

type Props = ViewProps<ShelfSettings>;
type Text = Props["text"];
type Size = ShelfSettings["cards"]["size"];
export const titleClass = "font-s-heading text-2xl font-medium text-balance sm:text-3xl";
const GRID = { large: "grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3", small: "grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5" } as const satisfies Record<Size, string>;
/** How wide a card is drawn, so the browser asks for the smallest picture that is enough. */
const SIZES = { large: "(min-width: 1024px) 33vw, 50vw", small: "(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw" } as const satisfies Record<Size, string>;

/** One product: a tall picture and, under it in the middle, its name and price. The whole card is its link. */
export function ProductCard({ card, name, size, text }: { card: ProductCardView; name: string; size: Size; text: Text }) {
  return (
    <li>
      <a href={card.href} className="group block space-y-3 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
        <div className="relative aspect-[4/5] w-full overflow-hidden rounded-store bg-s-soft">
          {card.picture ? <Picture picture={card.picture} alt={card.alt} sizes={SIZES[size]} className="transition duration-300 group-hover:opacity-85" /> : <PicturePlaceholder name={card.title || name} />}
          {!card.available && <span className="absolute inset-x-0 bottom-0 bg-s-bg/90 py-2 text-xs font-medium text-s-ink">{text("product.outOfStock")}</span>}
        </div>
        <div className="flex flex-col items-center gap-1 px-1">
          <h3 className={`text-pretty underline-offset-4 group-hover:underline ${size === "large" ? "text-base" : "text-sm"}`}>{card.title}</h3>
          <Price price={card.price} compareAt={card.compareAt} from={card.from} text={text} />
        </div>
      </a>
    </li>
  );
}

export function ProductGrid({ items, name, size, text }: { items: ProductCardView[]; name: string; size: Size; text: Text }) {
  return (
    <ul className={`grid ${GRID[size]}`}>
      {items.map((card) => (
        <ProductCard key={card.href} card={card} name={name} size={size} text={text} />
      ))}
    </ul>
  );
}

/** The whole store, one category, or what a search found. */
export function ProductList({ settings, catalog, facts, text }: Props) {
  const list = catalog?.list;
  if (!list) return null;
  return (
    <Container className="space-y-8 py-8 sm:py-10">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="space-y-1">
          <h1 className={titleClass}>{listTitle(list, text)}</h1>
          <p className="text-sm text-s-muted">{list.summary}</p>
        </div>
        <SearchForm list={list} text={text} />
      </div>
      {list.categories.length > 1 && list.kind !== "search" && <ListLinks centered label={text("catalog.categories")} links={list.categories} />}
      <ListFilters list={list} text={text} />
      {list.items.length === 0 ? <EmptyList list={list} text={text} /> : <ProductGrid items={list.items} name={facts.name} size={settings.cards.size} text={text} />}
      <ListPages list={list} text={text} />
    </Container>
  );
}

/** One product: its pictures one after another, and what buys it kept in view beside them on a wide screen. */
export function ProductPage({ settings, catalog, facts, text, picture, address }: Props) {
  const product = catalog?.product;
  if (!product) return null;
  const [first, ...rest] = product.pictures;
  return (
    <Container className="space-y-14 py-6 sm:py-8">
      <div className="grid items-start gap-8 lg:grid-cols-[3fr_2fr] lg:gap-14">
        <div className="space-y-4">
          <div className="aspect-[4/5] w-full overflow-hidden rounded-store bg-s-soft">{first ? <Picture picture={first.picture} alt={first.alt} eager sizes="(min-width: 1024px) 60vw, 100vw" /> : <PicturePlaceholder name={product.title || facts.name} />}</div>
          {rest.length > 0 && (
            <ul aria-label={text("product.pictures.label")} className="grid grid-cols-2 gap-4">
              {rest.map((item) => (
                <li key={item.picture.src} className="aspect-[4/5] overflow-hidden rounded-store bg-s-soft">
                  <Picture picture={item.picture} alt={item.alt} sizes="(min-width: 1024px) 30vw, 50vw" />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-6 lg:sticky lg:top-8">
          <nav aria-label={text("product.trail.label")}>
            <ol className="flex flex-wrap items-center gap-x-2 text-sm text-s-muted">
              {product.trail.map((step, index) => (
                <li key={step.href} className="flex items-center gap-x-2">
                  {index > 0 && <span aria-hidden>/</span>}
                  <a href={step.href} className="inline-flex min-h-9 items-center hover:text-s-ink hover:underline">
                    {step.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <h1 className={titleClass}>{product.title}</h1>
          <Price price={product.price} compareAt={product.compareAt} from={false} text={text} large />
          {product.options.length > 0 && <Options product={product} />}
          <BuyBox product={product} text={text} />
          {product.description && <Paragraphs text={product.description} className="text-s-muted" />}
          {product.specs.length > 0 && (
            <section aria-labelledby="specs-title" className="space-y-3">
              <h2 id="specs-title" className="text-sm font-semibold">
                {text("product.specs")}
              </h2>
              <Specs product={product} />
            </section>
          )}
          <Share product={product} text={text} />
        </div>
      </div>

      {product.sections.map((section, index) => (
        <section key={index} className="mx-auto max-w-3xl space-y-4 border-t border-s-line pt-8">
          {section.title && <h2 className="font-s-heading text-xl font-medium">{section.title}</h2>}
          <RichTextView content={section.content} picture={picture} address={address} />
        </section>
      ))}

      {product.others.length > 0 && (
        <section aria-labelledby="others-title" className="space-y-8 border-t border-s-line pt-10">
          <h2 id="others-title" className="text-center font-s-heading text-xl font-medium">
            {text("product.others")}
          </h2>
          <ProductGrid items={product.others} name={facts.name} size={settings.cards.size} text={text} />
        </section>
      )}
    </Container>
  );
}
