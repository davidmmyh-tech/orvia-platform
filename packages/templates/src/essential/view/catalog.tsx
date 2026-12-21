import type { ProductCardView } from "../../kit/catalog.ts";
import { BuyBox, EmptyList, ListFilters, ListLinks, ListPages, listTitle, Options, Price, SearchForm, Share, Specs } from "../../kit/catalog-parts.tsx";
import { Paragraphs, Picture, PicturePlaceholder } from "../../kit/parts.tsx";
import { RichTextView } from "../../kit/rich-text-view.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import type { EssentialSettings } from "../schema.ts";
import { Container } from "./parts.tsx";

type Props = ViewProps<EssentialSettings>;
type Text = Props["text"];
const titleClass = "font-s-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl";
/** One product in a list: the whole card is its link. */
export function ProductCard({ card, name, text }: { card: ProductCardView; name: string; text: Text }) {
  return (
    <li>
      <a href={card.href} className="group flex h-full flex-col gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
        <div className="relative aspect-square w-full overflow-hidden rounded-store bg-s-soft">
          {card.picture ? <Picture picture={card.picture} alt={card.alt} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" className="transition group-hover:scale-[1.02]" /> : <PicturePlaceholder name={card.title || name} />}
          {!card.available && <span className="absolute start-2 top-2 rounded-store bg-s-ink px-2 py-1 text-xs font-medium text-s-bg">{text("product.outOfStock")}</span>}
        </div>
        <div className="space-y-1">
          <h3 className="font-medium text-pretty group-hover:underline">{card.title}</h3>
          <Price price={card.price} compareAt={card.compareAt} from={card.from} text={text} />
        </div>
      </a>
    </li>
  );
}

export function ProductGrid({ items, name, text }: { items: ProductCardView[]; name: string; text: Text }) {
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((card) => (
        <ProductCard key={card.href} card={card} name={name} text={text} />
      ))}
    </ul>
  );
}

/** The whole store, one category, or what a search found: the same page, narrowed and sorted by links. */
export function ProductList({ catalog, facts, text }: Props) {
  const list = catalog?.list;
  if (!list) return null;
  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="space-y-1">
          <h1 className={titleClass}>{listTitle(list, text)}</h1>
          <p className="text-s-muted">{list.summary}</p>
        </div>
        <SearchForm list={list} text={text} />
      </div>
      {list.categories.length > 1 && list.kind !== "search" && <ListLinks label={text("catalog.categories")} links={list.categories} />}
      <ListFilters list={list} text={text} />
      {list.items.length === 0 ? (
        <EmptyList list={list} text={text} />
      ) : (
        <ProductGrid items={list.items} name={facts.name} text={text} />
      )}
      <ListPages list={list} text={text} />
    </Container>
  );
}

/** One product: its pictures, what it sells at, its choices, what it states and its formatted sections. */
export function ProductPage({ catalog, facts, text, picture, address }: Props) {
  const product = catalog?.product;
  if (!product) return null;
  const [first, ...rest] = product.pictures;
  return (
    <Container className="space-y-12 py-8 sm:py-12">
      <nav aria-label={text("product.trail.label")}>
        <ol className="flex flex-wrap items-center gap-x-2 text-sm text-s-muted">
          {product.trail.map((step) => (
            <li key={step.href} className="flex items-center gap-x-2">
              <a href={step.href} className="inline-flex min-h-9 items-center hover:text-s-ink hover:underline">
                {step.label}
              </a>
              <span aria-hidden>/</span>
            </li>
          ))}
          <li aria-current="page" className="text-s-ink">
            {product.title}
          </li>
        </ol>
      </nav>

      <div className="grid items-start gap-10 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="aspect-square w-full overflow-hidden rounded-store bg-s-soft">{first ? <Picture picture={first.picture} alt={first.alt} eager /> : <PicturePlaceholder name={product.title || facts.name} />}</div>
          {rest.length > 0 && (
            <ul aria-label={text("product.pictures.label")} className="grid grid-cols-4 gap-3">
              {rest.map((item) => (
                <li key={item.picture.src} className="aspect-square overflow-hidden rounded-store bg-s-soft">
                  <Picture picture={item.picture} alt={item.alt} sizes="(min-width: 1024px) 12vw, 25vw" />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-6">
          <h1 className={titleClass}>{product.title}</h1>
          <Price price={product.price} compareAt={product.compareAt} from={false} text={text} large />
          {product.options.length > 0 && <Options product={product} />}
          <BuyBox product={product} text={text} />
          {product.description && <Paragraphs text={product.description} className="text-s-muted" />}
          <Share product={product} text={text} />
        </div>
      </div>

      {product.specs.length > 0 && (
        <section aria-labelledby="specs-title" className="space-y-4">
          <h2 id="specs-title" className="font-s-heading text-2xl font-semibold">
            {text("product.specs")}
          </h2>
          <Specs product={product} />
        </section>
      )}

      {product.sections.map((section, index) => (
        <section key={index} className="max-w-3xl space-y-4">
          {section.title && <h2 className="font-s-heading text-2xl font-semibold">{section.title}</h2>}
          <RichTextView content={section.content} picture={picture} address={address} />
        </section>
      ))}

      {product.others.length > 0 && (
        <section aria-labelledby="others-title" className="space-y-6 border-t border-s-line pt-10">
          <h2 id="others-title" className="font-s-heading text-2xl font-semibold">
            {text("product.others")}
          </h2>
          <ProductGrid items={product.others} name={facts.name} text={text} />
        </section>
      )}
    </Container>
  );
}
