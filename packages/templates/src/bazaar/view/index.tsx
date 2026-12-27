import { addInPlace } from "../../kit/add-words.ts";
import { isPlatformPage } from "../../kit/catalog.ts";
import { AddInPlace } from "../../kit/motion/add-in-place.tsx";
import { customPageView } from "../../kit/page-blocks.tsx";
import { POLICY_KEYS } from "../../kit/pages.ts";
import type { TemplateView } from "../../kit/view-types.ts";
import { BAZAAR_PAGE_CSS } from "../custom-page.ts";
import { bazaar } from "../index.ts";
import type { BazaarSettings } from "../schema.ts";
import { CartView } from "./cart.tsx";
import { ProductList, ProductPage } from "./catalog.tsx";
import { Footer, Header } from "./chrome.tsx";
import { Home } from "./home.tsx";
import { About, Contact, NotFound, Policy } from "./pages.tsx";
import { ProductCard, type Props } from "./parts.tsx";

/** A custom page in Bazaar's look: its live blocks are the store's own cards. */
function Custom(props: Props) {
  const { facts, text } = props;
  return customPageView(props, BAZAAR_PAGE_CSS, {
    Card: ({ card }) => <ProductCard card={card} name={facts.name} text={text} className="border border-s-line" />,
    Grid: ({ items }) => (
      <ul className="grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((card) => (
          <ProductCard key={card.href} card={card} name={facts.name} text={text} className="border border-s-line" />
        ))}
      </ul>
    ),
  });
}

/** Bazaar's markup for every page a store has, drawn on the server from what it is handed. In the browser run the shelves' buttons, the cart's number and adding to the cart without leaving the page. */
function Page(props: Props) {
  const { page } = props;
  const add = addInPlace(props.catalog, props.text);
  const policy = POLICY_KEYS.find((key) => key === page);
  return (
    <>
      <Header {...props} />
      {/* The cart is drawn here from what the platform hands it; its other pages (the checkout…) come whole, with their own main. */}
      {page === "cart" && props.cart ? (
        <CartView cart={props.cart} />
      ) : isPlatformPage(page) ? (
        props.platform
      ) : (
        <main id="main" className="flex flex-1 flex-col">
          {page === "home" && <Home {...props} />}
          {page === "about" && <About {...props} />}
          {page === "contact" && <Contact {...props} />}
          {policy && <Policy {...props} policy={policy} />}
          {(page === "products" || page === "category" || page === "search") && <ProductList {...props} />}
          {page === "product" && <ProductPage {...props} />}
          {page === "custom" && <Custom {...props} />}
          {page === "notFound" && <NotFound {...props} />}
        </main>
      )}
      <Footer {...props} />
      {add && <AddInPlace {...add} />}
    </>
  );
}

export const bazaarView: TemplateView<BazaarSettings> = { Page, theme: bazaar.theme };
