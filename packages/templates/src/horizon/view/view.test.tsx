import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { contrast, defaultSettings, readSettings, type StoreFacts, templates } from "../../index.ts";
import { shop } from "../../test-catalog.ts";
import { type CartPageView, views, type ViewProps } from "../../view.ts";
import type { HorizonSettings } from "../schema.ts";
import { NIGHT_TEXT, nightOf } from "../../kit/night.ts";

const BACK = "11111111-1111-4111-8111-111111111111";
const RISE = "22222222-2222-4222-8222-222222222222";
const FRONT = "33333333-3333-4333-8333-333333333333";
const facts: StoreFacts = { name: "Test Business 1", offer: "Test goods.", logo: { main: null, dark: null }, colors: { main: "#0A7F5B", accent: null, background: "#FFFFFF", text: "#111111" }, fonts: { heading: null, body: null }, channels: [], country: "EG", languages: ["en"], defaultLanguage: "en" };

function render(settings: unknown = {}, page: ViewProps<HorizonSettings>["page"] = "home"): string {
  return renderToStaticMarkup(
    <views.horizon.Page
      settings={readSettings(templates.horizon, settings, 1) ?? defaultSettings(templates.horizon)}
      facts={facts}
      language="en"
      page={page}
      catalog={shop}
      custom={null}
      menu={[{ key: "home", label: "Home", href: "/", current: page === "home" }]}
      address={(path: string) => path}
      alternates={[]}
      href={() => "/contact"}
      picture={(id: string | null) => (id ? { src: `/media/${id}`, width: 1600, height: 1000 } : null)}
      model={() => null}
      video={() => null}
      text={(key: string) => `[${key}]`}
    />,
  );
}

/** docs/features/sites/templates.md, "Horizon" */
describe("Horizon", () => {
  it("draws its pages on a night of the brand's main colour, with light text, whatever the brand kit's background", () => {
    const theme = templates.horizon.theme(defaultSettings(templates.horizon), facts);
    expect(theme.colors.background).toBe(nightOf("#0A7F5B"));
    expect(theme.colors.text).toBe(NIGHT_TEXT);
    expect(contrast(theme.colors.text, theme.colors.background)).toBeGreaterThan(12);
    // A background the merchant chose is theirs, read as every store's is.
    const day = templates.horizon.theme(readSettings(templates.horizon, { theme: { colors: { background: "#F7F3EE" } } }, 1)!, facts);
    expect(day.colors.background).toBe("#F7F3EE");
    expect(day.colors.text).toBe("#111111");
  });

  it("moves the opening only when it has a picture and its motion is on; still, it is the same scene, whole", () => {
    expect(render()).not.toContain('data-scene="still"');
    const scene = render({ home: { hero: { picture: BACK, rise: RISE, front: FRONT } } });
    expect(scene).toContain('data-scene="still"');
    for (const id of [BACK, RISE, FRONT]) expect(scene).toContain(`/media/${id}`);
    // The title is between the far layers and the near one.
    expect(scene.indexOf(`/media/${RISE}`)).toBeLessThan(scene.indexOf("<h1"));
    expect(scene.indexOf("<h1")).toBeLessThan(scene.indexOf(`/media/${FRONT}`));
    expect(render({ home: { hero: { picture: BACK, move: false } } })).not.toContain("data-scene");
  });

  it("shows the store's first products, each leading to its page, as a reel from three, and nothing with the section off", () => {
    const page = render();
    expect(page).toContain('id="collection-title"');
    expect(page).toContain(`href="${shop.featured[0]!.href}"`);
    expect(page.match(/data-reel-item/g)).toHaveLength(Math.min(6, shop.featured.length));
    const many = renderToStaticMarkup(<views.horizon.Page settings={defaultSettings(templates.horizon)} facts={facts} language="en" page="home" catalog={{ ...shop, featured: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ ...shop.featured[0]!, href: `/products/p-${String(n)}` })) }} custom={null} menu={[]} address={(path) => path} alternates={[]} href={() => "/contact"} picture={() => null} model={() => null} video={() => null} text={(key) => `[${key}]`} />);
    expect(many.match(/data-reel-item/g)).toHaveLength(6);
    expect(many).toContain("data-[scene=live]:h-[300svh]");
    expect(render({ home: { products: { show: false } } })).not.toContain('id="collection-title"');
  });

  it("draws the route's steps and its number only where they are written", () => {
    expect(render()).not.toContain('id="route-title"');
    const html = render({ home: { route: { figure: { value: { en: "560 km" }, label: { en: "to Cairo" } }, steps: [{ title: { en: "Picked at dawn" }, text: { en: "Before the sun." } }, { title: { en: "" }, text: { en: "Untitled" } }] } } });
    expect(html).toContain("560 km");
    expect(html).toContain("Picked at dawn");
    expect(html).not.toContain("Untitled");
    expect(html).toContain("s-draw");
  });

  it("leads from the opening to the products while the store sells, else to the contact page", () => {
    expect(render()).toContain('href="/products"');
    const closed = renderToStaticMarkup(
      <views.horizon.Page settings={defaultSettings(templates.horizon)} facts={facts} language="en" page="home" catalog={{ ...shop, open: false, featured: [] }} custom={null} menu={[]} address={(path) => path} alternates={[]} href={() => "/contact"} picture={() => null} model={() => null} video={() => null} text={(key) => `[${key}]`} />,
    );
    expect(closed).toContain("[nav.contact]");
    expect(closed).not.toContain("[catalog.seeAll]");
  });

  it("draws the cart in its own look from what the platform hands it, with the kit's forms", () => {
    const words = { title: "Your cart", empty: "Empty.", emptyLink: "See the products", loadFailed: "Could not load.", retry: "Try again", update: "Update", remove: "Remove", subtotal: "Subtotal", codeLabel: "Discount code", codeApply: "Apply", codeRemove: "Remove code", checkout: "Go to checkout", continue: "Continue shopping" };
    const cart: CartPageView = { state: "filled", words, here: "/cart", action: "/api/cart", actions: true, problem: null, lines: [{ id: "line-1", title: "Dusk", href: "/products/dusk-1", picture: null, details: ["Size: 50 ml"], note: null, gone: false, quantity: 2, total: "EGP 3,600", quantityLabel: "Quantity of Dusk", removeLabel: "Remove Dusk" }], count: 2, subtotal: "EGP 3,600", discount: null, code: null, checkoutHref: "/checkout", blocked: null, shippingNote: "Shipping is chosen at checkout.", productsHref: "/products" };
    const draw = (shown: CartPageView | null) => renderToStaticMarkup(<views.horizon.Page settings={defaultSettings(templates.horizon)} facts={facts} language="en" page="cart" catalog={shop} custom={null} menu={[]} address={(path) => path} alternates={[]} href={() => "/"} picture={() => null} model={() => null} video={() => null} text={(key) => `[${key}]`} platform={<main>the platform cart</main>} cart={shown} />);
    const page = draw(cart);
    expect(page).toContain("Size: 50 ml");
    expect(page).toContain('action="/api/cart"');
    expect(page).toContain('name="lineId" value="line-1"');
    expect(page).toContain('href="/checkout"');
    expect(page).not.toContain("the platform cart");
    expect(draw({ ...cart, state: "empty", lines: [] })).toContain('href="/products"');
    // With no cart handed, the platform's page is placed as it is.
    expect(draw(null)).toContain("the platform cart");
  });

  it("marks the cart's link with what it holds where the page knows it, and asks nothing on the server", () => {
    const draw = (cartCount: NonNullable<typeof shop.cartCount>) => renderToStaticMarkup(<views.horizon.Page settings={defaultSettings(templates.horizon)} facts={facts} language="en" page="about" catalog={{ ...shop, cartHref: "/cart", cartCount }} custom={null} menu={[]} address={(path) => path} alternates={[]} href={() => "/"} picture={() => null} model={() => null} video={() => null} text={(key) => `[${key}]`} />);
    const known = draw({ known: 3 });
    expect(known).toContain('href="/cart"');
    expect(known.slice(known.indexOf('href="/cart"'), known.indexOf("</a>", known.indexOf('href="/cart"')))).toMatch(/\[nav\.cart\][\s\S]*>3<\/span>/);
    expect(draw({ from: "/api/cart/count" })).not.toMatch(/>\d+<\/span><\/a>/);
  });

  it("draws a product as the catalog may hold it: no picture, a title of 120 letters, a price from", () => {
    const long = "Amber and oud for the long cold hours of the desert night, distilled slowly in Siwa from what the oasis gives us all".slice(0, 120);
    const bare = { ...shop.featured[0]!, href: "/products/bare-1", title: long, picture: null, alt: "", from: true, available: false };
    const draw = (page: "home" | "product", catalog: typeof shop) => renderToStaticMarkup(<views.horizon.Page settings={defaultSettings(templates.horizon)} facts={facts} language="en" page={page} catalog={catalog} custom={null} menu={[]} address={(path) => path} alternates={[]} href={() => "/"} picture={() => null} model={() => null} video={() => null} text={(key) => `[${key}]`} />);
    const home = draw("home", { ...shop, featured: [bare, bare, bare].map((card, index) => ({ ...card, href: `/products/bare-${String(index)}` })) });
    // No empty picture: the night's placeholder, with the name's first letter; the whole title, held to two lines.
    expect(home).not.toMatch(/<img[^>]*src=""/);
    expect(home).toContain(">A</span>");
    expect(home).toContain(long);
    expect(home).toContain("line-clamp-2");
    expect(home).toContain("[product.from]");
    expect(home).toContain("[product.outOfStock]");
  });
});
