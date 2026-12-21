import { customPageView } from "../../kit/page-blocks.tsx";
import { isPolicy, PAGE_KEYS, type PageKey } from "../../kit/pages.ts";
import type { TemplateView, ViewProps } from "../../kit/view-types.ts";
import { SHELF_PAGE_CSS } from "../custom-page.ts";
import { shelf } from "../index.ts";
import type { ShelfSettings } from "../schema.ts";
import { ProductCard, ProductGrid, ProductList, ProductPage } from "./catalog.tsx";
import { Footer, Header } from "./chrome.tsx";
import { About, Contact, Home, NotFound, Policy } from "./pages.tsx";

/** Shelf's markup for every page a store has. It draws only from what it is handed, with no state and no script. */
const isPageKey = (page: string): page is PageKey => (PAGE_KEYS as readonly string[]).includes(page);

/** A custom page in Shelf's look: its live blocks are the store's own cards and buttons. */
function Custom(props: ViewProps<ShelfSettings>) {
  const { settings, facts, text } = props;
  const { size } = settings.cards;
  return customPageView(props, SHELF_PAGE_CSS, {
    Card: ({ card }) => <ProductCard card={card} name={facts.name} size="large" text={text} />,
    Grid: ({ items }) => <ProductGrid items={items} name={facts.name} size={size} text={text} />,
  });
}

function Page(props: ViewProps<ShelfSettings>) {
  const { page } = props;
  return (
    <>
      <Header {...props} />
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
      <Footer {...props} />
    </>
  );
}

export const shelfView: TemplateView<ShelfSettings> = { Page, theme: shelf.theme };
