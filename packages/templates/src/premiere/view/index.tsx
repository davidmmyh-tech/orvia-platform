import { isPlatformPage } from "../../kit/catalog.ts";
import { customPageView } from "../../kit/page-blocks.tsx";
import { isPolicy, PAGE_KEYS, type PageKey } from "../../kit/pages.ts";
import { Price } from "../../kit/catalog-parts.tsx";
import { Picture, PicturePlaceholder } from "../../kit/parts.tsx";
import type { ProductCardView } from "../../kit/catalog.ts";
import type { TemplateView, ViewProps } from "../../kit/view-types.ts";
import { PREMIERE_PAGE_CSS } from "../custom-page.ts";
import { premiere } from "../index.ts";
import type { PremiereSettings } from "../schema.ts";
import { CartView } from "./cart.tsx";
import { Footer, Header } from "./chrome.tsx";
import { About, Contact, Home, NotFound, Policy, ProductPage } from "./pages.tsx";

/** Premiere's markup for every page a store has. Drawn on the server from what it is handed; only the opening's film runs in the browser. */
const isPageKey = (page: string): page is PageKey => (PAGE_KEYS as readonly string[]).includes(page);

/** The product as a custom page's live block shows it: its picture, its name and price. */
function Card({ card, name, text }: { card: ProductCardView; name: string; text: ViewProps<PremiereSettings>["text"] }) {
  return (
    <li>
      <a href={card.href} className="group block space-y-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-main">
        <div className="aspect-square overflow-hidden rounded-store bg-s-soft">{card.picture ? <Picture picture={card.picture} alt={card.alt} sizes="(min-width: 1024px) 25vw, 50vw" /> : <PicturePlaceholder name={card.title || name} />}</div>
        <div className="space-y-1">
          <h3 className="font-medium group-hover:underline">{card.title}</h3>
          <Price price={card.price} compareAt={card.compareAt} from={card.from} text={text} />
        </div>
      </a>
    </li>
  );
}

/** A custom page in Premiere's look: its live blocks are the product's card and button. */
function Custom(props: ViewProps<PremiereSettings>) {
  const { facts, text } = props;
  return customPageView(props, PREMIERE_PAGE_CSS, {
    Card: ({ card }) => <Card card={card} name={facts.name} text={text} />,
    Grid: ({ items }) => (
      <ul className="grid grid-cols-2 gap-6 lg:grid-cols-4">
        {items.map((card) => (
          <Card key={card.href} card={card} name={facts.name} text={text} />
        ))}
      </ul>
    ),
  });
}

function Page(props: ViewProps<PremiereSettings>) {
  const { page } = props;
  return (
    <>
      <Header {...props} />
      {/* The cart is drawn here from what the platform hands it; its other pages (the checkout…) come whole, with their own main. */}
      {page === "cart" && props.cart ? (
        <CartView cart={props.cart} />
      ) : isPlatformPage(page) ? (
        props.platform
      ) : (
        <main id="main" className="flex-1">
          {page === "home" && <Home {...props} />}
          {page === "about" && <About {...props} />}
          {page === "contact" && <Contact {...props} />}
          {isPageKey(page) && isPolicy(page) && <Policy {...props} policy={page} />}
          {page === "product" && <ProductPage {...props} />}
          {page === "custom" && <Custom {...props} />}
          {page === "notFound" && <NotFound {...props} />}
        </main>
      )}
      <Footer {...props} />
    </>
  );
}

export const premiereView: TemplateView<PremiereSettings> = { Page, theme: premiere.theme };
