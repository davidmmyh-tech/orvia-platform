import { isPlatformPage } from "../../kit/catalog.ts";
import { customPageView } from "../../kit/page-blocks.tsx";
import { isPolicy, PAGE_KEYS, type PageKey } from "../../kit/pages.ts";
import type { TemplateView, ViewProps } from "../../kit/view-types.ts";
import { HORIZON_PAGE_CSS } from "../custom-page.ts";
import { horizon } from "../index.ts";
import type { HorizonSettings } from "../schema.ts";
import { SmoothScroll } from "../../kit/motion/smooth-scroll.tsx";
import { CartView } from "./cart.tsx";
import { ProductCard, ProductGrid, ProductList, ProductPage } from "./catalog.tsx";
import { Footer, Header } from "./chrome.tsx";
import { Home } from "./home.tsx";
import { About, Contact, NotFound, Policy } from "./pages.tsx";

/**
 * Horizon's markup for every page a store has. Drawn on the server from what it is handed; only
 * its two scenes (the opening and the collection) run in the browser, through the motion kit, and
 * each is whole without them.
 */
const isPageKey = (page: string): page is PageKey => (PAGE_KEYS as readonly string[]).includes(page);

/** A custom page in Horizon's look: its live blocks are the store's own cards. */
function Custom(props: ViewProps<HorizonSettings>) {
  const { facts, text } = props;
  return customPageView(props, HORIZON_PAGE_CSS, {
    Card: ({ card }) => <ProductCard card={card} name={facts.name} text={text} />,
    Grid: ({ items }) => <ProductGrid items={items} name={facts.name} text={text} />,
  });
}

function Page(props: ViewProps<HorizonSettings>) {
  const { page } = props;
  return (
    <>
      <Header {...props} />
      {/* The cart is drawn in Horizon's look from what the platform hands it; its other pages (the checkout…) come whole, with their own main. */}
      {page === "cart" && props.cart ? (
        <CartView {...props} cart={props.cart} />
      ) : isPlatformPage(page) ? (
        props.platform
      ) : (
        <main id="main" className="flex-1">
          {page === "home" && <Home {...props} />}
          {page === "about" && <About {...props} />}
          {page === "contact" && <Contact {...props} />}
          {isPageKey(page) && isPolicy(page) && <Policy {...props} policy={page} />}
          {(page === "products" || page === "category" || page === "search") && <ProductList {...props} />}
          {page === "product" && <ProductPage {...props} />}
          {page === "custom" && <Custom {...props} />}
          {page === "notFound" && <NotFound {...props} />}
        </main>
      )}
      <Footer {...props} />
      {/* Its pages are told as they scroll: a wheel glides them (the kit's, off under reduced motion). */}
      <SmoothScroll />
    </>
  );
}

export const horizonView: TemplateView<HorizonSettings> = { Page, theme: horizon.theme };
