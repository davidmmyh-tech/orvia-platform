import type { ProductCardView } from "../../kit/catalog.ts";
import { BuyBox, EmptyList, ListFilters, ListLinks, ListPages, listTitle, Options, Price, SearchForm, Share } from "../../kit/catalog-parts.tsx";
import { Paragraphs, Picture } from "../../kit/parts.tsx";
import { RichTextView } from "../../kit/rich-text-view.tsx";
import { Container, display, label, NightBand, NightPlaceholder, type Props, sectionTitle, skyOf } from "./parts.tsx";

type Text = Props["text"];

/** The light a picture stands in: a pool of moonlight from above, in the link colour, with no frame. */
const pool = "bg-[radial-gradient(ellipse_80%_70%_at_50%_0%,color-mix(in_srgb,var(--s-link)_16%,transparent),transparent_70%),linear-gradient(to_bottom,color-mix(in_srgb,var(--s-ink)_5%,transparent),transparent)]";

/**
 * One product in a list: its picture in a pool of moonlight, a horizon line that draws itself under
 * it on hover, its name in spaced capitals and its price in the link colour. The whole card is its link.
 */
export function ProductCard({ card, name, text, className = "" }: { card: ProductCardView; name: string; text: Text; className?: string }) {
  return (
    <li className={`s-reveal ${className}`}>
      <a href={card.href} className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-link">
        <div className={`relative aspect-[4/5] w-full overflow-hidden rounded-store ${pool}`}>
          {card.picture ? <Picture picture={card.picture} alt={card.alt} sizes="(min-width: 1024px) 30vw, 50vw" className="transition duration-700 ease-out group-hover:scale-[1.04]" /> : <NightPlaceholder name={card.title || name} />}
          {!card.available && <span className={`absolute inset-x-0 bottom-0 bg-s-bg/75 py-2 text-center text-[0.625rem] text-s-ink backdrop-blur ${label}`}>{text("product.outOfStock")}</span>}
        </div>
        <span aria-hidden className="mx-auto mt-px block h-px w-full origin-center scale-x-0 bg-[linear-gradient(to_right,transparent,var(--s-link),transparent)] transition-transform duration-500 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100" />
        <div className="mt-4 space-y-1.5 text-center">
          <h3 className="line-clamp-2 font-s-heading text-sm uppercase tracking-[0.16em] text-pretty rtl:text-base rtl:tracking-normal">{card.title}</h3>
          <div className="flex justify-center text-s-link">
            <Price price={card.price} compareAt={card.compareAt} from={card.from} text={text} />
          </div>
        </div>
      </a>
    </li>
  );
}

export function ProductGrid({ items, name, text }: { items: ProductCardView[]; name: string; text: Text }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-14 sm:gap-x-8 lg:grid-cols-3 lg:gap-x-12">
      {items.map((card) => (
        <ProductCard key={card.href} card={card} name={name} text={text} />
      ))}
    </ul>
  );
}

/** The whole store, one category, or what a search found: the night band with the title and the count, then the search, the ways to narrow it, and the products. */
export function ProductList(props: Props) {
  const { catalog, facts, text } = props;
  const list = catalog?.list;
  if (!list) return null;
  return (
    <>
      <NightBand sky={skyOf(props)} eyebrow={list.summary} title={listTitle(list, text)}>
        <div className="flex w-full justify-center pt-2">
          <SearchForm list={list} text={text} />
        </div>
      </NightBand>
      <Container className="space-y-12 pt-4 pb-16 sm:pb-24">
        {list.categories.length > 1 && list.kind !== "search" && <ListLinks label={text("catalog.categories")} links={list.categories} centered />}
        <ListFilters list={list} text={text} />
        {list.items.length === 0 ? <EmptyList list={list} text={text} /> : <ProductGrid items={list.items} name={facts.name} text={text} />}
        <ListPages list={list} text={text} />
      </Container>
    </>
  );
}

/**
 * One product: it stands on a lit horizon beside its name, price, choices and the button that buys
 * it; under them what it states and its sections in one reading column, then the store's others.
 */
export function ProductPage({ catalog, facts, text, picture, address }: Props) {
  const product = catalog?.product;
  if (!product) return null;
  const [first, ...rest] = product.pictures;
  return (
    <>
      <Container className="py-10 sm:py-16">
        <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-20">
          <div className="space-y-4">
            <div className="relative">
              <div className={`aspect-square w-full overflow-hidden rounded-store ${pool}`}>{first ? <Picture picture={first.picture} alt={first.alt} eager sizes="(min-width: 1024px) 50vw, 100vw" /> : <NightPlaceholder name={product.title || facts.name} />}</div>
              {/* The horizon it stands on. */}
              <span aria-hidden className="absolute inset-x-[8%] -bottom-px h-px bg-[linear-gradient(to_right,transparent,var(--s-link),transparent)] shadow-[0_0_24px_2px_color-mix(in_srgb,var(--s-link)_45%,transparent)]" />
            </div>
            {rest.length > 0 && (
              <ul aria-label={text("product.pictures.label")} className="grid grid-cols-4 gap-3 pt-2">
                {rest.map((item) => (
                  <li key={item.picture.src} className={`aspect-square overflow-hidden rounded-store ${pool}`}>
                    <Picture picture={item.picture} alt={item.alt} sizes="(min-width: 1024px) 12vw, 25vw" />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-8 lg:sticky lg:top-28 lg:pt-6">
            <div className="space-y-5">
              <nav aria-label={text("product.trail.label")}>
                <ol className={`flex flex-wrap items-center gap-x-2.5 text-[0.6875rem] text-s-ink/55 ${label}`}>
                  {product.trail.map((step) => (
                    <li key={step.href} className="flex items-center gap-x-2.5">
                      <a href={step.href} className="inline-flex min-h-9 items-center transition-colors hover:text-s-ink">
                        {step.label}
                      </a>
                      <span aria-hidden className="text-s-link">
                        ·
                      </span>
                    </li>
                  ))}
                  <li aria-current="page" className="min-w-0 max-w-full truncate text-s-ink/80">
                    {product.title}
                  </li>
                </ol>
              </nav>
              {/* A title may run to 120 letters: a long one is set smaller so the price stays near it. */}
              <h1 className={`${display} leading-[1.05] ${[...product.title].length > 48 ? "text-2xl sm:text-3xl" : "text-4xl sm:text-5xl"}`}>{product.title}</h1>
              <div className="text-s-link">
                <Price price={product.price} compareAt={product.compareAt} from={false} text={text} large />
              </div>
            </div>
            {product.description && <Paragraphs text={product.description} className="text-lg text-pretty text-s-ink/75" />}
            <div className="space-y-6 border-t border-s-line pt-8">
              {product.options.length > 0 && <Options product={product} />}
              <BuyBox product={product} text={text} />
            </div>
            <Share product={product} text={text} />
          </div>
        </div>
      </Container>

      {(product.specs.length > 0 || product.sections.length > 0) && (
        <Container className="pb-8 sm:pb-12">
          <div className="mx-auto max-w-3xl space-y-14 border-t border-s-line pt-14">
            {product.specs.length > 0 && (
              <section aria-labelledby="specs-title" className="space-y-6">
                <h2 id="specs-title" className={`${label} text-center text-s-link`}>
                  {text("product.specs")}
                </h2>
                <dl className="divide-y divide-s-line">
                  {product.specs.map((spec) => (
                    <div key={spec.name} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5">
                      <dt className="text-s-ink/60">{spec.name}</dt>
                      <dd className="font-medium">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {product.sections.map((section, index) => (
              <section key={index} className="space-y-5">
                {section.title && <h2 className={`${label} text-center text-s-link`}>{section.title}</h2>}
                <RichTextView content={section.content} picture={picture} address={address} />
              </section>
            ))}
          </div>
        </Container>
      )}

      {product.others.length > 0 && (
        <section aria-labelledby="others-title" className="relative mt-12 overflow-hidden pt-20 pb-16 sm:pb-24">
          <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(to_right,transparent,color-mix(in_srgb,var(--s-link)_70%,transparent),transparent)]" />
          <span aria-hidden className="absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_50%_100%_at_50%_0%,color-mix(in_srgb,var(--s-link)_12%,transparent),transparent)]" />
          <Container className="relative space-y-12">
            <h2 id="others-title" className={`${sectionTitle} text-center`}>
              {text("product.others")}
            </h2>
            <ProductGrid items={product.others} name={facts.name} text={text} />
          </Container>
        </section>
      )}
    </>
  );
}
