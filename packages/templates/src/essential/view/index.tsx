import { isPolicy } from "../../kit/pages.ts";
import { resolveTheme } from "../../kit/theme.ts";
import type { TemplateView, ViewProps } from "../../kit/view-types.ts";
import type { EssentialSettings } from "../schema.ts";
import { Footer, Header } from "./chrome.tsx";
import { Home } from "./home.tsx";
import { About, Contact, NotFound, Policy } from "./pages.tsx";

/**
 * Essential's markup for every page a store has so far (plan 10, stage 5): home, about, contact,
 * the policies and "not found". It draws only from what it is handed, with no state and no
 * script, so the stores app renders it on the server and the editor can draw it again in the
 * browser from changed settings.
 */
function Page(props: ViewProps<EssentialSettings>) {
  const { page } = props;
  return (
    <>
      <Header {...props} />
      <main id="main" className="flex-1">
        {page === "home" && <Home {...props} />}
        {page === "about" && <About {...props} />}
        {page === "contact" && <Contact {...props} />}
        {page !== "notFound" && isPolicy(page) && <Policy {...props} policy={page} />}
        {page === "notFound" && <NotFound {...props} />}
      </main>
      <Footer {...props} />
    </>
  );
}

export const essentialView: TemplateView<EssentialSettings> = {
  Page,
  theme: (settings, facts) => resolveTheme(settings.theme, facts),
};
