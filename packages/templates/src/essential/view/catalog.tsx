import type { CatalogListView, ProductBuyView, ProductCardView, ProductView } from "../../kit/catalog.ts";
import { RichTextView } from "../../kit/rich-text-view.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import type { EssentialSettings } from "../schema.ts";
import { Container, Paragraphs, Picture, PicturePlaceholder } from "./parts.tsx";

type Props = ViewProps<EssentialSettings>;
type Text = Props["text"];
const titleClass = "font-s-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl";
const chip = "inline-flex min-h-9 items-center rounded-s border px-3 text-sm transition";
const chipTone = (current: boolean) => (current ? "border-s-ink bg-s-ink text-s-bg" : "border-s-line text-s-ink hover:border-s-ink");

/** A price as a card and a product page write it: the price it sells at, and the one crossed out beside it. */
function Price({ price, compareAt, from, text, large = false }: { price: string | null; compareAt: string | null; from: boolean; text: Text; large?: boolean }) {
  if (!price) return null;
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 tabular-nums ${large ? "text-2xl" : "text-base"}`}>
      {from && <span className="text-sm text-s-muted">{text("product.from")}</span>}
      <span className="font-semibold">{price}</span>
      {compareAt && (
        <s className="text-sm text-s-muted">
          <span className="sr-only">{text("product.was")} </span>
          {compareAt}
        </s>
      )}
    </p>
  );
}

/** One product in a list: the whole card is its link. */
export function ProductCard({ card, name, text }: { card: ProductCardView; name: string; text: Text }) {
  return (
    <li>
      <a href={card.href} className="group flex h-full flex-col gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
        <div className="relative aspect-square w-full overflow-hidden rounded-s bg-s-soft">
          {card.picture ? <Picture picture={card.picture} alt={card.alt} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" className="transition group-hover:scale-[1.02]" /> : <PicturePlaceholder name={card.title || name} />}
          {!card.available && <span className="absolute start-2 top-2 rounded-s bg-s-ink px-2 py-1 text-xs font-medium text-s-bg">{text("product.outOfStock")}</span>}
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

/** The search form: a plain form that asks for the search page, so it works with no script. */
function SearchForm({ list, text }: { list: CatalogListView; text: Text }) {
  return (
    <form action={list.searchAction} method="get" role="search" className="flex w-full max-w-md gap-2">
      <label className="flex-1">
        <span className="sr-only">{text("search.label")}</span>
        <input type="search" name="q" defaultValue={list.query} placeholder={text("search.label")} maxLength={80} className="min-h-11 w-full rounded-s border border-s-line bg-s-bg px-4 text-s-ink placeholder:text-s-muted focus-visible:outline-2 focus-visible:outline-s-main" />
      </label>
      <button type="submit" className="min-h-11 rounded-s bg-s-main px-5 text-sm font-semibold text-s-on-main transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main">
        {text("search.submit")}
      </button>
    </form>
  );
}

function Links({ label, links }: { label: string; links: CatalogListView["sorts"] }) {
  return (
    <nav aria-label={label} className="space-y-2">
      <p className="text-sm font-semibold">{label}</p>
      <ul className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.href + link.label}>
            <a href={link.href} aria-current={link.current ? "true" : undefined} rel="nofollow" className={`${chip} ${chipTone(link.current)}`}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The whole store, one category, or what a search found: the same page, narrowed and sorted by links. */
export function ProductList({ catalog, facts, text }: Props) {
  const list = catalog?.list;
  if (!list) return null;
  const title = list.kind === "search" ? text("search.title") : (list.title ?? text("catalog.title"));
  const empty = list.notice === "short" ? text("search.short") : list.notice === "limited" ? text("search.limited") : list.kind === "search" ? text("search.empty") : text("catalog.empty");
  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="space-y-1">
          <h1 className={titleClass}>{title}</h1>
          <p className="text-s-muted">{list.summary}</p>
        </div>
        <SearchForm list={list} text={text} />
      </div>
      {list.categories.length > 1 && list.kind !== "search" && <Links label={text("catalog.categories")} links={list.categories} />}
      <div className="flex flex-wrap items-start gap-x-10 gap-y-5 border-y border-s-line py-5">
        <Links label={text("catalog.sort.label")} links={list.sorts} />
        {list.filters.map((filter) => (
          <Links key={filter.name} label={filter.name} links={filter.choices} />
        ))}
        {list.price && (
          <form action={list.price.action} method="get" className="space-y-2">
            <p className="text-sm font-semibold">{text("catalog.price.label")}</p>
            {list.price.hidden.map((item, index) => (
              <input key={index} type="hidden" name={item.name} value={item.value} />
            ))}
            <div className="flex flex-wrap items-center gap-2">
              {(["priceMin", "priceMax"] as const).map((name) => (
                <label key={name}>
                  <span className="sr-only">{text(name === "priceMin" ? "catalog.price.min" : "catalog.price.max")}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    name={name}
                    defaultValue={name === "priceMin" ? list.price!.min : list.price!.max}
                    placeholder={text(name === "priceMin" ? "catalog.price.min" : "catalog.price.max")}
                    maxLength={12}
                    className="min-h-9 w-24 rounded-s border border-s-line bg-s-bg px-3 text-sm text-s-ink placeholder:text-s-muted focus-visible:outline-2 focus-visible:outline-s-main"
                  />
                </label>
              ))}
              <button type="submit" className={`${chip} ${chipTone(false)}`}>
                {text("catalog.price.apply")}
              </button>
            </div>
          </form>
        )}
        {list.clear && (
          <a href={list.clear} rel="nofollow" className="inline-flex min-h-9 items-center self-end text-sm text-s-link underline underline-offset-4">
            {text("catalog.filters.clear")}
          </a>
        )}
      </div>
      {list.items.length === 0 ? (
        <p role={list.notice === "limited" ? "alert" : undefined} className="rounded-s border border-s-line bg-s-soft p-6 text-s-muted">
          {empty}
        </p>
      ) : (
        <ProductGrid items={list.items} name={facts.name} text={text} />
      )}
      {list.pages && (
        <nav aria-label={text("catalog.pages.label")} className="flex flex-wrap items-center justify-between gap-4 border-t border-s-line pt-6">
          {/* A way that is not there keeps its place, so the other never moves. */}
          <a href={list.pages.previous ?? undefined} rel="nofollow" aria-disabled={list.pages.previous ? undefined : "true"} className={`${chip} ${list.pages.previous ? chipTone(false) : "invisible border-transparent"}`}>
            {text("catalog.pages.previous")}
          </a>
          <p className="text-sm text-s-muted tabular-nums">{list.pages.summary}</p>
          <a href={list.pages.next ?? undefined} rel="nofollow" aria-disabled={list.pages.next ? undefined : "true"} className={`${chip} ${list.pages.next ? chipTone(false) : "invisible border-transparent"}`}>
            {text("catalog.pages.next")}
          </a>
        </nav>
      )}
    </Container>
  );
}

function Options({ product }: { product: ProductView }) {
  return (
    <div className="space-y-4">
      {product.options.map((option) => (
        <div key={option.name} role="group" aria-label={option.name} className="space-y-2">
          <p className="text-sm font-semibold">{option.name}</p>
          <ul className="flex flex-wrap gap-2">
            {option.values.map((value) => (
              <li key={value.label}>
                {value.href ? (
                  // The same page with this choice: a variant is a parameter of the product's one address.
                  <a href={value.href} rel="nofollow" aria-current={value.chosen ? "true" : undefined} className={`${chip} ${chipTone(value.chosen)} ${value.available ? "" : "line-through opacity-60"}`}>
                    {value.label}
                  </a>
                ) : (
                  <span aria-disabled="true" className={`${chip} border-s-line text-s-muted line-through opacity-50`}>
                    {value.label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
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
          <div className="aspect-square w-full overflow-hidden rounded-s bg-s-soft">{first ? <Picture picture={first.picture} alt={first.alt} eager /> : <PicturePlaceholder name={product.title || facts.name} />}</div>
          {rest.length > 0 && (
            <ul aria-label={text("product.pictures.label")} className="grid grid-cols-4 gap-3">
              {rest.map((item) => (
                <li key={item.picture.src} className="aspect-square overflow-hidden rounded-s bg-s-soft">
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
          {product.buy ? (
            <BuyForm buy={product.buy} text={text} />
          ) : (
            <div className="space-y-2">
              {/* Nothing is bought from this page: the button says so and takes no press. */}
              <button type="button" disabled aria-describedby="buy-note" className="inline-flex min-h-12 w-full items-center justify-center rounded-s bg-s-main px-7 py-3 font-semibold text-s-on-main opacity-60 sm:w-auto">
                {product.available ? text("product.addToCart") : text("product.outOfStock")}
              </button>
              <p id="buy-note" className="text-sm text-s-muted">
                {product.available ? text("product.addToCart.soon") : text("product.unavailable")}
              </p>
            </div>
          )}
          {product.description && <Paragraphs text={product.description} className="text-s-muted" />}
          <div className="space-y-2 border-t border-s-line pt-5">
            <p className="text-sm font-semibold">{text("product.share.label")}</p>
            <ul className="flex flex-wrap gap-2">
              <li>
                <a href={product.share.whatsapp} target="_blank" rel="noopener noreferrer nofollow" className={`${chip} ${chipTone(false)}`}>
                  {text("product.share.whatsapp")}
                </a>
              </li>
              <li>
                {/* The platform's own script copies it; with no script the address is there to copy by hand. */}
                <button type="button" data-copy={product.share.url} className={`${chip} ${chipTone(false)}`}>
                  {text("product.share.copy")}
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {product.specs.length > 0 && (
        <section aria-labelledby="specs-title" className="space-y-4">
          <h2 id="specs-title" className="font-s-heading text-2xl font-semibold">
            {text("product.specs")}
          </h2>
          <dl className="divide-y divide-s-line rounded-s border border-s-line">
            {product.specs.map((spec) => (
              <div key={spec.name} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3">
                <dt className="font-medium">{spec.name}</dt>
                <dd className="text-s-muted">{spec.value}</dd>
              </div>
            ))}
          </dl>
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

/** The chosen variant to the cart: a plain form the store's host takes, then shows the cart. The browser checks what is required and how long. */
function BuyForm({ buy, text }: { buy: ProductBuyView; text: Text }) {
  const field = "min-h-11 w-full rounded-s border border-s-line bg-s-bg px-3 py-2 text-s-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main";
  return (
    <form method="post" action={buy.action} className="space-y-4">
      <input type="hidden" name="variantId" value={buy.variantId} />
      <input type="hidden" name="next" value={buy.next} />
      {buy.questions.map((question) => (
        <div key={question.name} className="space-y-1.5">
          <label htmlFor={`buy-${question.name}`} className="block text-sm font-medium">
            {question.label}
            {!question.required && <span className="font-normal text-s-muted"> ({text("product.optional")})</span>}
          </label>
          <input id={`buy-${question.name}`} name={question.name} required={question.required} maxLength={question.maxLength} autoComplete="off" className={field} />
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label htmlFor="buy-quantity" className="block text-sm font-medium">
            {text("product.quantity")}
          </label>
          <input id="buy-quantity" name="quantity" type="number" inputMode="numeric" min={1} max={buy.maxQuantity} defaultValue={1} required className={`${field} w-24`} />
        </div>
        <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center rounded-s bg-s-main px-7 py-3 font-semibold text-s-on-main transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main sm:w-auto">
          {text("product.addToCart")}
        </button>
      </div>
    </form>
  );
}
