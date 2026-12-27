import type { ProductCardView, ShelfView } from "../../kit/catalog.ts";
import { textIn } from "../../kit/localized.ts";
import { linkTarget, Picture, PicturePlaceholder } from "../../kit/parts.tsx";
import { arch, Awning, buttonOnMain, Container, counter, floor, ProductCard, ProductGrid, type Props, sectionTitle, ShelfRow, ShelfTitle, type Text } from "./parts.tsx";

/** What stands in a category's doorway: the first of its products that has a picture. */
const standIn = (shelf: ShelfView): ProductCardView | undefined => shelf.items.find((card) => card.picture);
const idOf = (shelf: ShelfView): string => `shelf-${shelf.href.split("/").pop() ?? ""}`;
const sayIn =
  ({ language, facts }: Pick<Props, "language" | "facts">) =>
  (value: Parameters<typeof textIn>[0]) =>
    textIn(value, language, facts.defaultLanguage);

/** The opening: the store's words on its main colour, and beside them its picture in a wide arch, or a product from each of three categories in three. */
function Opening(props: Props) {
  const { settings, facts, picture, href, catalog } = props;
  const say = sayIn(props);
  const { hero } = settings.home;
  const shown = picture(hero.picture);
  const line = say(hero.text) || facts.offer || "";
  const three = shown ? [] : (catalog?.shelves ?? []).flatMap((shelf) => standIn(shelf) ?? []).slice(0, 3);
  const doors = three.length === 3;
  const heights = ["h-[70%]", "h-[92%]", "h-[80%]"];
  return (
    <section className={`relative grid overflow-hidden rounded-store bg-s-main text-s-on-main sm:min-h-[27rem] ${shown || doors ? "sm:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]" : ""}`}>
      <div className="flex flex-col items-start justify-center gap-4 p-6 sm:gap-5 sm:p-10">
        <h1 className="font-s-heading text-3xl leading-[1.12] font-bold text-balance sm:text-4xl xl:text-5xl">{say(hero.title) || facts.name}</h1>
        {line && <p className="max-w-md text-pretty opacity-90 sm:text-lg">{line}</p>}
        {say(hero.button) && (
          <a href={catalog?.open ? catalog.productsHref : href("contact")} className={`mt-1 ${buttonOnMain}`}>
            {say(hero.button)}
          </a>
        )}
      </div>
      {shown && (
        <div className="flex items-end px-6 sm:ps-0 sm:pe-8 sm:pt-8">
          <div className={`aspect-[4/3] w-full overflow-hidden bg-s-bg sm:aspect-auto sm:h-full ${arch}`}>
            <Picture picture={shown} eager sizes="(min-width: 1024px) 34vw, 90vw" className="!rounded-none" />
          </div>
        </div>
      )}
      {doors && (
        <div aria-hidden className="flex h-48 items-end justify-center gap-3 px-6 sm:h-full sm:gap-4 sm:ps-0 sm:pe-8">
          {three.map((card, index) => (
            <span key={card.href} className={`flex-1 overflow-hidden bg-s-bg ${arch} ${heights[index]}`}>
              <Picture picture={card.picture!} sizes="(min-width: 1024px) 20vw, 40vw" eager className="!rounded-none" />
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/** One product on a stall of its own beside the opening. On a phone its picture lies beside its words. */
function Stall({ card, title, name, text }: { card: ProductCardView; title: string; name: string; text: Text }) {
  return (
    <section aria-labelledby="stall-title" className={`flex flex-col overflow-hidden ${counter}`}>
      <Awning />
      <h2 id="stall-title" className="px-4 pt-2 font-s-heading font-bold">
        {title}
      </h2>
      <ul className="flex flex-1 flex-col p-1">
        <ProductCard card={card} name={name} text={text} sizes="(min-width: 1024px) 20rem, 90vw" className="flex-1 [&_.aspect-square]:max-lg:aspect-[2/1] [&_h3]:!min-h-0 [&_h3]:!text-base" />
      </ul>
    </section>
  );
}

/** The categories as doors in a wall: an arch each, with a product of its own standing in it. */
function Doors({ shelves, title, text }: { shelves: ShelfView[]; title: string; text: Text }) {
  return (
    <section aria-labelledby="doors-title">
      <h2 id="doors-title" className={title ? `mb-4 ${sectionTitle}` : "sr-only"}>
        {title || text("catalog.categories")}
      </h2>
      <ul className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-5 sm:gap-x-4 lg:flex">
        {shelves.map((shelf) => {
          const card = standIn(shelf);
          return (
            <li key={shelf.href} className="lg:max-w-44 lg:flex-1">
              <a href={shelf.href} className="group/door block space-y-2 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
                <span className={`block aspect-square overflow-hidden bg-s-bg ring-2 ring-transparent transition-shadow group-hover/door:ring-s-accent ${arch}`}>
                  {card ? <Picture picture={card.picture!} sizes="(min-width: 1024px) 11rem, 22vw" className="!rounded-none" /> : <PicturePlaceholder name={shelf.label} className="!rounded-none [&_span]:!text-5xl" />}
                </span>
                <span className="block text-xs leading-snug font-bold text-balance sm:text-sm">{shelf.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Two shelves side by side, four products on each. */
function Pair({ shelves, name, text }: { shelves: ShelfView[]; name: string; text: Text }) {
  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-6">
      {shelves.map((shelf) => (
        <section key={shelf.href} aria-labelledby={idOf(shelf)} className="space-y-3">
          <ShelfTitle id={idOf(shelf)} title={shelf.label} href={shelf.href} text={text} />
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-2">
            {shelf.items.slice(0, 4).map((card) => (
              <ProductCard key={card.href} card={card} name={name} text={text} sizes="(min-width: 640px) 18rem, 45vw" />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The one wide panel among the shelves. */
function Banner(props: Props) {
  const { settings, picture, href } = props;
  const say = sayIn(props);
  const { banner } = settings.home;
  const shown = picture(banner.picture);
  return (
    <section aria-labelledby="banner-title" className={`grid overflow-hidden rounded-store bg-s-main text-s-on-main ${shown ? "sm:grid-cols-2" : ""}`}>
      <div className="flex flex-col items-start justify-center gap-3 p-6 sm:p-10">
        <h2 id="banner-title" className="font-s-heading text-2xl leading-tight font-bold text-balance sm:text-3xl">
          {say(banner.title)}
        </h2>
        {say(banner.text) && <p className="max-w-md text-pretty opacity-90">{say(banner.text)}</p>}
        {say(banner.button.label) && (
          <a href={href(banner.button.to)} {...linkTarget(banner.button.to)} className={`mt-2 ${buttonOnMain}`}>
            {say(banner.button.label)}
          </a>
        )}
      </div>
      {shown && (
        <div className="aspect-[16/9]">
          <Picture picture={shown} className="!rounded-none" />
        </div>
      )}
    </section>
  );
}

/** Shelves in the order of the page: a long row, then two side by side, and again. */
export function blocksOf(shelves: ShelfView[]): ShelfView[][] {
  const blocks: ShelfView[][] = [];
  for (let at = 0; at < shelves.length; ) {
    const size = blocks.length % 2 === 1 && at + 1 < shelves.length ? 2 : 1;
    blocks.push(shelves.slice(at, at + size));
    at += size;
  }
  return blocks;
}

/**
 * The home page is the shop floor: the opening, the categories' doors, what is on sale under its
 * awning, a shelf for each category, and the first of the whole store. Everything on it but the
 * opening, the banner and the reasons is the catalog's own, so it changes as the store does.
 */
export function Home(props: Props) {
  const { settings, facts, catalog, text } = props;
  const say = sayIn(props);
  const { categories, offers, banner, products, reasons } = settings.home;
  const shelves = catalog?.shelves ?? [];
  const featured = catalog?.featured ?? [];
  const sale = offers.show ? (catalog?.offers ?? null) : null;
  const saleTitle = say(offers.title) || (sale?.label ?? "");
  // The stall beside the opening has an offer that can be bought now, or else the store's first product.
  const best = sale?.items.find((card) => card.available) ?? null;
  const stall = best ?? featured.find((card) => card.available && card.picture) ?? null;
  const rows = settings.home.shelves.show ? blocksOf(shelves) : [];
  const panel = banner.show && say(banner.title) ? <Banner {...props} /> : null;
  const points = reasons.show ? reasons.items.map((item) => ({ title: say(item.title), text: say(item.text) })).filter((item) => item.title || item.text) : [];

  return (
    <div className={floor}>
      <Container className="space-y-10 py-3 sm:space-y-14 sm:py-6">
        <div className={`grid gap-3 sm:gap-4 ${stall ? "lg:grid-cols-[minmax(0,1fr)_20rem]" : ""}`}>
          <Opening {...props} />
          {stall && <Stall card={stall} title={best ? saleTitle : text("catalog.title")} name={facts.name} text={text} />}
        </div>

        {categories.show && shelves.length > 1 && <Doors shelves={shelves} title={say(categories.title)} text={text} />}

        {sale && sale.items.length > 1 && (
          <section aria-labelledby="offers-title" className="overflow-hidden rounded-store bg-[color-mix(in_srgb,var(--s-accent)_18%,var(--s-bg))]">
            <Awning />
            <div className="space-y-3 p-3 pt-2 sm:p-5 sm:pt-3">
              <ShelfTitle id="offers-title" title={saleTitle} href={sale.href} text={text} />
              <ShelfRow shelf={{ ...sale, label: saleTitle }} name={facts.name} text={text} />
            </div>
          </section>
        )}

        {rows.map((block, index) => (
          <div key={block[0]!.href} className="space-y-10 sm:space-y-14">
            {block.length === 2 ? (
              <Pair shelves={block} name={facts.name} text={text} />
            ) : (
              <section aria-labelledby={idOf(block[0]!)} className="space-y-3">
                <ShelfTitle id={idOf(block[0]!)} title={block[0]!.label} href={block[0]!.href} text={text} />
                <ShelfRow shelf={block[0]!} name={facts.name} text={text} />
              </section>
            )}
            {index === Math.min(1, rows.length - 1) && panel}
          </div>
        ))}
        {rows.length === 0 && panel}

        {(products.show || rows.length === 0) && featured.length > 0 && catalog && (
          <section aria-labelledby="all-title" className="space-y-3">
            <ShelfTitle id="all-title" title={say(products.title) || text("catalog.title")} href={catalog.productsHref} text={text} />
            <ProductGrid items={featured} name={facts.name} text={text} across="page" />
          </section>
        )}

        {points.length > 0 && (
          <ul className={`grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2 sm:p-8 lg:flex ${counter}`}>
            {points.map((point, index) => (
              <li key={index} className="flex flex-1 gap-4">
                <span aria-hidden className={`mt-1 h-9 w-7 shrink-0 bg-s-accent ${arch}`} />
                <div>
                  {point.title && <h2 className="font-s-heading font-bold">{point.title}</h2>}
                  {point.text && <p className="text-sm text-s-muted">{point.text}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Container>
    </div>
  );
}
