import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultSettings, readSettings, type StoreFacts, templates } from "../../index.ts";
import { product, shop } from "../../test-catalog.ts";
import { views, type ViewProps } from "../../view.ts";
import type { ShowcaseSettings } from "../schema.ts";

const MODEL = "33333333-3333-4333-8333-333333333333";
const POSTER = "44444444-4444-4444-8444-444444444444";
const facts: StoreFacts = { name: "Test Business 1", offer: "One test jug.", logo: { main: null, dark: null }, colors: { main: "#0A7F5B", accent: null, background: null, text: null }, fonts: { heading: null, body: null }, channels: [], country: "EG", languages: ["en"], defaultLanguage: "en" };

function render(page: ViewProps<ShowcaseSettings>["page"], settings: unknown = {}, catalog: ViewProps<ShowcaseSettings>["catalog"] = { ...shop, product }): string {
  return renderToStaticMarkup(
    <views.showcase.Page
      settings={readSettings(templates.showcase, settings, 1) ?? defaultSettings(templates.showcase)}
      facts={facts}
      language="en"
      page={page}
      catalog={catalog}
      custom={null}
      menu={[{ key: "home", label: "Home", href: "/", current: page === "home" }]}
      address={(path: string) => path}
      alternates={[]}
      href={() => "/"}
      picture={(id: string | null) => (id === POSTER ? { src: `/media/${POSTER}`, width: 1024, height: 1024 } : null)}
      model={(id: string | null) => (id === MODEL ? { src: `/media/${MODEL}` } : null)}
      video={() => null}
      text={(key: string) => `[${key}]`}
    />,
  );
}

/** docs/features/sites/templates.md, "Showcase" */
describe("Showcase", () => {
  it("puts the product on stage: its model over its picture, which is all a page with no script shows", () => {
    const html = render("home", { home: { hero: { model: MODEL, picture: POSTER } } });
    expect(html).toContain('role="img" aria-label="Test bag"');
    expect(html).toContain(`src="/media/${POSTER}"`);
    // The model is loaded by the viewer in the browser, never by the page's markup.
    expect(html).not.toContain(`/media/${MODEL}`);
  });

  it("shows the picture alone where there is no model, and the product's own where no picture is set", () => {
    expect(render("home", { home: { hero: { picture: POSTER } } })).not.toContain('role="img"');
    expect(render("home")).toContain(product.pictures[0]!.picture.src);
  });

  it("buys the product on the home page, under its own heading", () => {
    const html = render("home");
    expect(html).toContain('href="#buy"');
    expect(html).toContain('id="buy"');
    expect(html).toContain("Make it yours</h2>");
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("draws only the details and questions that say something, as the browser opens them", () => {
    const html = render("home", { home: { highlights: { items: [{ title: { en: "Local clay" }, text: { en: "Dug near the workshop." } }, { title: { en: "" }, text: { en: "" } }] }, questions: { items: [{ question: { en: "Why is it damp?" }, answer: { en: "That is how it cools." } }, { question: { en: "Empty answer" }, answer: { en: "" } }] } } });
    expect(html).toContain("Local clay");
    expect(html.match(/<li class="s-reveal/g)).toHaveLength(1);
    expect(html).toContain("<details");
    expect(html).toContain("Why is it damp?");
    expect(html).not.toContain("Empty answer");
  });

  it("leads to the contact page while the store sells nothing yet", () => {
    const html = render("home", {}, { ...shop, open: false, product: null });
    expect(html).not.toContain('id="buy"');
    expect(html).toContain("[nav.contact]");
  });
});
