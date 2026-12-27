import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultSettings, readSettings, type StoreFacts, templates } from "../../index.ts";
import { product, shop } from "../../test-catalog.ts";
import { views, type ViewProps } from "../../view.ts";
import type { PremiereSettings } from "../schema.ts";
import { openingSteps } from "./opening.tsx";

const FILM = "33333333-3333-4333-8333-333333333333";
const PHONE = "44444444-4444-4444-8444-444444444444";
const PICTURE = "55555555-5555-4555-8555-555555555555";
const facts: StoreFacts = { name: "Test Business 1", offer: "One test lantern.", logo: { main: null, dark: null }, colors: { main: "#0A7F5B", accent: null, background: null, text: null }, fonts: { heading: null, body: null }, channels: [], country: "EG", languages: ["en"], defaultLanguage: "en" };

function render(home: unknown = {}, catalog: ViewProps<PremiereSettings>["catalog"] = { ...shop, product }): string {
  return renderToStaticMarkup(
    <views.premiere.Page
      settings={readSettings(templates.premiere, { home }, 1) ?? defaultSettings(templates.premiere)}
      facts={facts}
      language="en"
      page="home"
      catalog={catalog}
      custom={null}
      menu={[]}
      address={(path: string) => path}
      alternates={[]}
      href={() => "/contact"}
      picture={(id: string | null) => (id === PICTURE ? { src: `/media/${PICTURE}`, width: 1600, height: 900 } : null)}
      model={() => null}
      video={(id: string | null) => (id === FILM || id === PHONE ? { src: `/media/${id}/video`, poster: { src: `/media/${id}`, width: 1600, height: 900 }, width: 1600, height: 900 } : null)}
      text={(key: string) => `[${key}]`}
    />,
  );
}

/** docs/features/sites/templates.md, "Premiere" */
describe("Premiere", () => {
  it("opens on the film's first picture, which is all a page with no script shows; the film itself is fetched in the browser", () => {
    const html = render({ film: { video: FILM, phone: PHONE } });
    expect(html).toContain('data-film="waiting"');
    expect(html).toContain(`src="/media/${FILM}"`);
    expect(html).toContain(`srcSet="/media/${PHONE}"`);
    expect(html).not.toContain(`${FILM}/video`);
    expect(html).toContain('data-scene="still"');
  });

  it("shows the one film there is on every screen", () => {
    for (const film of [{ video: FILM }, { phone: PHONE }]) {
      const html = render({ film });
      expect(html).toContain('data-film="waiting"');
      expect(html).not.toContain("<source");
    }
  });

  it("fills the screen with the picture while there is no film, and with the product's own where none is set", () => {
    const html = render({ hero: { picture: PICTURE } });
    expect(html).not.toContain("data-film");
    expect(html).toContain(`/media/${PICTURE}`);
    expect(render()).toContain(product.pictures[0]!.picture.src);
  });

  it("tells what is written over the film in order, leaves out what says nothing, and keeps one main heading", () => {
    const html = render({ film: { video: FILM, beats: [{ title: { en: "Cut by hand" }, text: { en: "" } }, { title: { en: "" }, text: { en: "" } }, { title: { en: "Then it lights" }, text: { en: "Warm and low." } }] } });
    expect(html.indexOf("Cut by hand")).toBeLessThan(html.indexOf("Then it lights"));
    expect(html.match(/--in\d,1/g)!.some((name) => name.startsWith("--in3"))).toBe(false);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("keeps the header in view, over the film on the home page without taking room from it", () => {
    expect(render({ film: { video: FILM } })).toMatch(/<header data-top="true" class="group\/bar sticky top-0 z-30 h-0/);
  });

  it("leads to the price and the button on the same page, and to the contact page while nothing is sold", () => {
    const html = render({ film: { video: FILM } });
    expect(html.match(/href="#buy"/g)).toHaveLength(2);
    expect(html).toContain('id="buy"');
    const closed = render({ film: { video: FILM } }, { ...shop, open: false, product: null });
    expect(closed).not.toContain("#buy");
    expect(closed).toContain("[nav.contact]");
  });

  it("gives each thing told its own part of the scroll, none over another, all between the title and the price", () => {
    for (const beats of [0, 1, 2, 3, 4]) {
      const steps = openingSteps(beats);
      let last = steps.gone![1];
      for (let index = 1; index <= beats; index += 1) {
        const [from, to] = [steps[`in${String(index)}`]!, steps[`out${String(index)}`]!];
        expect(from[0]).toBeGreaterThanOrEqual(last - 1e-9);
        expect(to[0]).toBeGreaterThan(from[1]);
        last = to[1];
      }
      expect(steps.here![0]).toBeGreaterThan(last);
    }
  });
});
