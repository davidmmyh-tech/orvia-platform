import type { ReactNode } from "react";
import type { CatalogListView, ProductBuyView, ProductCardView, ProductView } from "./catalog.ts";
import type { StoreTextKey } from "./view-types.ts";

/**
 * What works the same on every template's catalog pages: prices, the search, a list's links and
 * price form, a product's choices and the form that adds it to the cart. In the store's own
 * colours, fonts and corners. Plain links and forms, no script. A template decides where each
 * stands and draws its own cards.
 */
type Text = (key: StoreTextKey) => string;
const chip = "inline-flex min-h-9 items-center rounded-store border px-3 text-sm transition";
const chipTone = (current: boolean) => (current ? "border-s-ink bg-s-ink text-s-bg" : "border-s-line text-s-ink hover:border-s-ink");

/** A price as a card and a product page write it: the price it sells at, and the one crossed out beside it. */
export function Price({ price, compareAt, from, text, large = false }: { price: string | null; compareAt: string | null; from: boolean; text: Text; large?: boolean }) {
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

/** What a list's page is called. */
export const listTitle = (list: CatalogListView, text: Text): string => (list.kind === "search" ? text("search.title") : (list.title ?? text("catalog.title")));

/** The search form: a plain form that asks for the search page, so it works with no script. */
export function SearchForm({ list, text }: { list: CatalogListView; text: Text }) {
  if (!list.searchAction) return null;
  return (
    <form action={list.searchAction} method="get" role="search" className="flex w-full max-w-md gap-2">
      <label className="flex-1">
        <span className="sr-only">{text("search.label")}</span>
        <input type="search" name="q" defaultValue={list.query} placeholder={text("search.label")} maxLength={80} className="min-h-11 w-full rounded-store border border-s-line bg-s-bg px-4 text-s-ink placeholder:text-s-muted focus-visible:outline-2 focus-visible:outline-s-main" />
      </label>
      <button type="submit" className="min-h-11 rounded-store bg-s-main px-5 text-sm font-semibold text-s-on-main transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main">
        {text("search.submit")}
      </button>
    </form>
  );
}

/** One row of links that narrow or sort a list. */
export function ListLinks({ label, links, centered = false }: { label: string; links: CatalogListView["sorts"]; centered?: boolean }) {
  return (
    <nav aria-label={label} className={`space-y-2 ${centered ? "text-center" : ""}`}>
      <p className="text-sm font-semibold">{label}</p>
      <ul className={`flex flex-wrap gap-2 ${centered ? "justify-center" : ""}`}>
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

/** How a list is sorted and narrowed: links, and a form for the price. */
export function ListFilters({ list, text }: { list: CatalogListView; text: Text }) {
  return (
    <div className="flex flex-wrap items-start gap-x-10 gap-y-5 border-y border-s-line py-5">
      <ListLinks label={text("catalog.sort.label")} links={list.sorts} />
      {list.filters.map((filter) => (
        <ListLinks key={filter.name} label={filter.name} links={filter.choices} />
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
                  className="min-h-9 w-24 rounded-store border border-s-line bg-s-bg px-3 text-sm text-s-ink placeholder:text-s-muted focus-visible:outline-2 focus-visible:outline-s-main"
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
  );
}

/** Why a list shows nothing. */
export function EmptyList({ list, text }: { list: CatalogListView; text: Text }) {
  const empty = list.notice === "short" ? text("search.short") : list.notice === "limited" ? text("search.limited") : list.kind === "search" ? text("search.empty") : text("catalog.empty");
  return (
    <p role={list.notice === "limited" ? "alert" : undefined} className="rounded-store border border-s-line bg-s-soft p-6 text-s-muted">
      {empty}
    </p>
  );
}

/** The way to a list's other pages; nothing when it has one. */
export function ListPages({ list, text }: { list: CatalogListView; text: Text }) {
  if (!list.pages) return null;
  return (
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
  );
}

/**
 * The product to the cart, straight from its card: a plain form, or where the shopper has
 * something to choose first, a link to its page. On a page with `AddInPlace` the form is sent
 * without leaving the page and the link opens the choices there.
 */
export function QuickAdd({ card, text, className, children }: { card: ProductCardView; text: Text; className: string; children: ReactNode }) {
  if (!card.quickBuy) return null;
  if (!card.quickBuy.variantId) {
    return (
      <a href={card.href} rel="nofollow" data-pick={card.quickBuy.choices} data-pick-title={card.title} aria-label={`${text("pick.title")}: ${card.title}`} className={className}>
        {children}
      </a>
    );
  }
  return (
    <form method="post" action={card.quickBuy.action} data-add-to-cart={card.title} className="transition-opacity aria-busy:opacity-50">
      <input type="hidden" name="variantId" value={card.quickBuy.variantId} />
      <input type="hidden" name="next" value={card.quickBuy.next} />
      <input type="hidden" name="quantity" value="1" />
      <button type="submit" aria-label={`${text("product.addToCart")}: ${card.title}`} className={className}>
        {children}
      </button>
    </form>
  );
}

/** A product's choices. */
export function Options({ product }: { product: ProductView }) {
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

/** What buys the chosen variant, or a button that takes no press and says why. */
export function BuyBox({ product, text }: { product: ProductView; text: Text }) {
  if (product.buy) return <BuyForm buy={product.buy} title={product.title} id="buy" text={text} />;
  return (
    <div className="space-y-2">
      {/* Nothing is bought from this page: the button says so and takes no press. */}
      <button type="button" disabled aria-describedby="buy-note" className="inline-flex min-h-12 w-full items-center justify-center rounded-store bg-s-main px-7 py-3 font-semibold text-s-on-main opacity-60 sm:w-auto">
        {product.available ? text("product.addToCart") : text("product.outOfStock")}
      </button>
      <p id="buy-note" className="text-sm text-s-muted">
        {product.available ? text("product.addToCart.soon") : text("product.unavailable")}
      </p>
    </div>
  );
}

/** The chosen variant to the cart: a plain form the store's host takes, then shows the cart. The browser checks what is required and how long. */
export function BuyForm({ buy, title, id, text }: { buy: ProductBuyView; title: string; id: string; text: Text }) {
  const field = "min-h-11 w-full rounded-store border border-s-line bg-s-bg px-3 py-2 text-s-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main";
  return (
    <form method="post" action={buy.action} data-add-to-cart={title} className="space-y-4 transition-opacity aria-busy:opacity-60">
      <input type="hidden" name="variantId" value={buy.variantId} />
      <input type="hidden" name="next" value={buy.next} />
      {buy.questions.map((question) => (
        <div key={question.name} className="space-y-1.5">
          <label htmlFor={`${id}-${question.name}`} className="block text-sm font-medium">
            {question.label}
            {!question.required && <span className="font-normal text-s-muted"> ({text("product.optional")})</span>}
          </label>
          <input id={`${id}-${question.name}`} name={question.name} required={question.required} maxLength={question.maxLength} autoComplete="off" className={field} />
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-quantity`} className="block text-sm font-medium">
            {text("product.quantity")}
          </label>
          <input id={`${id}-quantity`} name="quantity" type="number" inputMode="numeric" min={1} max={buy.maxQuantity} defaultValue={1} required className={`${field} w-24`} />
        </div>
        <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center rounded-store bg-s-main px-7 py-3 font-semibold text-s-on-main transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main sm:w-auto">
          {text("product.addToCart")}
        </button>
      </div>
    </form>
  );
}

/** The product's address to send on. */
export function Share({ product, text }: { product: ProductView; text: Text }) {
  return (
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
  );
}

/** What the product states, name and value. */
export function Specs({ product }: { product: ProductView }) {
  return (
    <dl className="divide-y divide-s-line rounded-store border border-s-line">
      {product.specs.map((spec) => (
        <div key={spec.name} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3">
          <dt className="font-medium">{spec.name}</dt>
          <dd className="text-s-muted">{spec.value}</dd>
        </div>
      ))}
    </dl>
  );
}
