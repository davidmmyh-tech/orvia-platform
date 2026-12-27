import type { CatalogListView } from "../../kit/catalog.ts";
import { BuyBox, EmptyList, ListPages, listTitle, Options, Price, Share } from "../../kit/catalog-parts.tsx";
import { Paragraphs, PicturePlaceholder } from "../../kit/parts.tsx";
import { RichTextView } from "../../kit/rich-text-view.tsx";
import { Awning, Container, counter, floor, pageTitle, ProductGrid, type Props, Saving, sectionTitle, type Text, WholePicture } from "./parts.tsx";

const chip = "inline-flex min-h-10 items-center rounded-store px-3 text-sm whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main";
const row = "flex min-h-10 items-center gap-2.5 text-sm transition hover:text-s-link focus-visible:outline-2 focus-visible:outline-s-main";

/** The filters, as a board beside the list: the categories, then each thing the list is narrowed by, a line per choice. Plain links and one form. */
function Board({ list, text }: { list: CatalogListView; text: Text }) {
  const heading = "mb-1 font-s-heading font-bold";
  return (
    <div className="divide-y divide-s-line [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      {list.clear && (
        <p>
          <a href={list.clear} rel="nofollow" className="inline-flex min-h-10 items-center text-sm font-bold text-s-link underline-offset-4 hover:underline">
            {text("catalog.filters.clear")}
          </a>
        </p>
      )}
      {list.kind !== "search" && list.categories.length > 1 && (
        <nav aria-label={text("catalog.categories")}>
          <p className={heading}>{text("catalog.categories")}</p>
          <ul>
            {list.categories.map((item) => (
              <li key={item.href}>
                <a href={item.href} aria-current={item.current ? "true" : undefined} className={`${row} aria-[current=true]:font-bold aria-[current=true]:text-s-link`}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {list.filters.map((filter) => (
        <nav key={filter.name} aria-label={filter.name}>
          <p className={heading}>{filter.name}</p>
          <ul>
            {filter.choices.map((choice) => (
              <li key={choice.href + choice.label}>
                <a href={choice.href} rel="nofollow" aria-current={choice.current ? "true" : undefined} className={`group/choice ${row}`}>
                  <span aria-hidden className="inline-flex size-5 shrink-0 items-center justify-center rounded-[min(var(--s-radius),0.3rem)] border border-s-muted text-transparent group-aria-[current=true]/choice:border-s-main group-aria-[current=true]/choice:bg-s-main group-aria-[current=true]/choice:text-s-on-main">
                    <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" className="size-3">
                      <path d="m2 6.5 2.7 2.7L10 3.5" />
                    </svg>
                  </span>
                  {choice.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ))}
      {list.price && (
        <form action={list.price.action} method="get">
          <p className={heading}>{text("catalog.price.label")}</p>
          {list.price.hidden.map((item, index) => (
            <input key={index} type="hidden" name={item.name} value={item.value} />
          ))}
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(["priceMin", "priceMax"] as const).map((name) => {
              const label = text(name === "priceMin" ? "catalog.price.min" : "catalog.price.max");
              return (
                <input
                  key={name}
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  name={name}
                  aria-label={label}
                  placeholder={label}
                  defaultValue={name === "priceMin" ? list.price!.min : list.price!.max}
                  maxLength={12}
                  className="h-10 w-full min-w-0 rounded-store border border-s-line bg-s-bg px-3 text-sm placeholder:text-s-muted focus-visible:outline-2 focus-visible:outline-s-main"
                />
              );
            })}
          </div>
          <button type="submit" className={`${chip} mt-2 w-full justify-center bg-s-ink font-bold text-s-bg hover:opacity-90`}>
            {text("catalog.price.apply")}
          </button>
        </form>
      )}
    </div>
  );
}

/** The whole store, one category, or what a search found: a board of filters beside a dense grid. On a phone the board folds into one line. */
export function ProductList({ catalog, facts, text }: Props) {
  const list = catalog?.list;
  if (!list) return null;
  const chosen = list.filters.flatMap((filter) => filter.choices).filter((choice) => choice.current);
  return (
    <div className={floor}>
      <Container className="grid items-start gap-x-6 gap-y-4 py-5 sm:py-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside aria-label={text("catalog.filters.label")} className={`hidden p-5 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto ${counter}`}>
          <Board list={list} text={text} />
        </aside>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h1 className={pageTitle}>{listTitle(list, text)}</h1>
              <p className="text-sm text-s-muted">{list.summary}</p>
            </div>
            <nav aria-label={text("catalog.sort.label")} className="-mx-3 max-w-[calc(100%+1.5rem)] overflow-x-auto px-3 py-1 [scrollbar-width:none]">
              <ul className="flex gap-1.5">
                {list.sorts.map((sort) => (
                  <li key={sort.href + sort.label}>
                    <a href={sort.href} rel="nofollow" aria-current={sort.current ? "true" : undefined} className={`${chip} ${sort.current ? "bg-s-ink font-bold text-s-bg" : "bg-s-bg hover:text-s-link"}`}>
                      {sort.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <details className={`group/board lg:hidden ${counter}`}>
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-bold [&::-webkit-details-marker]:hidden">
              {text("catalog.filters.label")}
              <svg aria-hidden viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3.5 transition-transform group-open/board:rotate-180">
                <path d="m2 4 4 4 4-4" />
              </svg>
            </summary>
            <div className="border-t border-s-line p-4">
              <Board list={list} text={text} />
            </div>
          </details>
          {/* What narrows the list now, each taken away by pressing it. */}
          {chosen.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {chosen.map((choice) => (
                <li key={choice.href}>
                  <a href={choice.href} rel="nofollow" className={`${chip} gap-2 bg-s-accent font-medium text-s-on-accent hover:opacity-90`}>
                    {choice.label}
                    <svg aria-hidden viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.8" className="size-3">
                      <path d="m2.5 2.5 7 7m0-7-7 7" />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {list.items.length === 0 ? <EmptyList list={list} text={text} /> : <ProductGrid items={list.items} name={facts.name} text={text} />}
          <ListPages list={list} text={text} />
        </div>
      </Container>
    </div>
  );
}

/** One product: its pictures, what it is, and beside them the till, a counter of its own with the price and the button. */
export function ProductPage({ catalog, facts, text, picture, address }: Props) {
  const product = catalog?.product;
  if (!product) return null;
  const [first, ...rest] = product.pictures;
  return (
    <div className={floor}>
      <Container className="space-y-6 py-4 sm:space-y-10 sm:py-6">
        <div className="space-y-3">
          <nav aria-label={text("product.trail.label")}>
            <ol className="flex flex-wrap items-center gap-x-2 text-sm text-s-muted">
              {product.trail.map((step) => (
                <li key={step.href} className="flex items-center gap-x-2">
                  <a href={step.href} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-s-ink hover:underline">
                    {step.label}
                  </a>
                  <span aria-hidden>/</span>
                </li>
              ))}
              <li aria-current="page" className="line-clamp-1 text-s-ink">
                {product.title}
              </li>
            </ol>
          </nav>

          {/* On a phone the till comes right after the choices: what is said of the product is under it. */}
          <div className={`grid gap-x-8 gap-y-6 overflow-hidden md:grid-cols-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_19rem] lg:grid-rows-[auto_1fr] ${counter}`}>
            <div className="space-y-3 p-4 pb-0 sm:p-6 md:pb-6 lg:row-span-2">
              <div className="relative aspect-square">
                {first ? <WholePicture picture={first.picture} alt={first.alt} eager sizes="(min-width: 1024px) 34vw, 100vw" className="rounded-store" /> : <PicturePlaceholder name={product.title || facts.name} />}
                {product.saving && <Saving className="absolute start-0 top-0 !text-sm">{product.saving}</Saving>}
              </div>
              {rest.length > 0 && (
                <ul aria-label={text("product.pictures.label")} className="grid grid-cols-4 gap-2">
                  {rest.map((item) => (
                    <li key={item.picture.src} className="aspect-square overflow-hidden rounded-store border border-s-line p-1">
                      <WholePicture picture={item.picture} alt={item.alt} sizes="10rem" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-5 px-4 sm:px-6 md:ps-0 md:pt-6 lg:pe-0">
              <h1 className="font-s-heading text-2xl leading-snug font-bold text-balance sm:text-3xl">{product.title}</h1>
              {product.options.length > 0 && <Options product={product} />}
            </div>
            <aside aria-label={text("product.addToCart")} className="self-start md:max-lg:pe-6 lg:row-span-2 lg:h-full lg:border-s lg:border-s-line">
              <Awning className="md:max-lg:rounded-store" />
              <div className="space-y-5 p-4 pt-3 sm:p-6 sm:pt-4 md:max-lg:px-0 [&_button[type=submit]]:!w-full">
                <Price price={product.price} compareAt={product.compareAt} from={false} text={text} large />
                <BuyBox product={product} text={text} />
                <Share product={product} text={text} />
              </div>
            </aside>
            <div className="space-y-6 px-4 pb-5 empty:hidden sm:px-6 md:pb-6 md:ps-0 md:max-lg:col-span-2 md:max-lg:ps-6 lg:col-start-2 lg:pe-0">
              {product.description && <Paragraphs text={product.description} className="text-s-muted" />}
              {product.specs.length > 0 && (
                <section aria-labelledby="specs-title">
                  <h2 id="specs-title" className="mb-2 font-s-heading font-bold">
                    {text("product.specs")}
                  </h2>
                  <dl className="overflow-hidden rounded-store text-sm">
                    {product.specs.map((spec) => (
                      <div key={spec.name} className="grid grid-cols-[2fr_3fr] gap-x-4 px-3 py-2.5 odd:bg-s-soft">
                        <dt className="text-s-muted">{spec.name}</dt>
                        <dd className="font-medium">{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </div>
          </div>
        </div>

        {product.sections.length > 0 && (
          <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2">
            {product.sections.map((section, index) => (
              <section key={index} className={`space-y-3 p-5 sm:p-6 ${counter}`}>
                {section.title && <h2 className={sectionTitle}>{section.title}</h2>}
                <RichTextView content={section.content} picture={picture} address={address} />
              </section>
            ))}
          </div>
        )}

        {product.others.length > 0 && (
          <section aria-labelledby="others-title" className="space-y-3">
            <h2 id="others-title" className={sectionTitle}>
              {text("product.others")}
            </h2>
            <ProductGrid items={product.others} name={facts.name} text={text} across="four" />
          </section>
        )}
      </Container>
    </div>
  );
}
