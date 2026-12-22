import { isPlatformPage } from "../../kit/catalog.ts";
import { isPolicy, PAGE_KEYS, type PageKey } from "../../kit/pages.ts";
import type { TemplateView, ViewProps } from "../../kit/view-types.ts";
import { essential } from "../index.ts";
import type { EssentialSettings } from "../schema.ts";
import { ProductList, ProductPage } from "./catalog.tsx";
import { Footer, Header } from "./chrome.tsx";
import { Custom } from "./custom.tsx";
import { Home } from "./home.tsx";
import { About, Contact, NotFound, Policy } from "./pages.tsx";

/**
 * Essential's markup for every page a store has so far: home, about, contact, the policies,
 * "not found", and the catalog's (a list of products, one product), and a custom one. It draws only from what it is handed, with no state and no
 * script, so the stores app renders it on the server and the editor can draw it again in the
 * browser from changed settings.
 */
const isPageKey = (page: string): page is PageKey => (PAGE_KEYS as readonly string[]).includes(page);

function Page(props: ViewProps<EssentialSettings>) {
  const { page } = props;
  return (
    <>
      <Header {...props} />
      {/* One of the platform's pages (the cart, the checkout…) comes whole, with its own main. */}
      {isPlatformPage(page) ? (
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
    </>
  );
}

export const essentialView: TemplateView<EssentialSettings> = {
  Page,
  theme: essential.theme,
};
