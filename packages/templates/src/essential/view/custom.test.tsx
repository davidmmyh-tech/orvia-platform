import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { customSlugOf, defaultSettings, pageBlockKey, type PageNode, type StoreFacts, templates } from "../../index.ts";
import { type CustomPageView, type PageBlockView, views } from "../../view.ts";

const FILE = "11111111-1111-4111-8111-111111111111";
const facts: StoreFacts = { name: "Test Business 1", offer: null, logo: { main: null, dark: null }, colors: { main: null, accent: null, background: null, text: null }, fonts: { heading: null, body: null }, channels: [], country: "EG", languages: ["en", "ar"], defaultLanguage: "en" };

function render(tree: PageNode[], change: Partial<CustomPageView> = {}): string {
  return renderToStaticMarkup(
    <views.essential.Page
      settings={defaultSettings(templates.essential)}
      facts={facts}
      language="en"
      page="custom"
      catalog={null}
      custom={{ title: "Winter", tree, css: "", language: "en", blocks: {}, ...change }}
      menu={[{ key: "page:size-guide", label: "Size guide", href: "/pages/size-guide", current: false }, { key: "page:winter", label: "Winter", href: "/pages/winter", current: true }]}
      address={(path: string) => `/t${path}`}
      alternates={[]}
      href={() => "/"}
      picture={(id: string | null) => (id === FILE ? { src: `/media/${FILE}`, width: 800, height: 600 } : null)}
      model={() => null}
      video={() => null}
      text={(key: string) => `[${key}]`}
    />,
  );
}

/** docs/features/sites/custom-pages.md */
describe("a custom page in Essential", () => {
  it("is drawn inside the store's own header and footer, with the menu's pages in both", () => {
    const html = render([{ tag: "h1", children: ["Winter"] }]);
    expect(html).toMatch(/<header.*<main.*<h1>Winter<\/h1>.*<\/main>.*<footer/s);
    expect(html).toContain('href="/pages/size-guide"');
    expect(html).toMatch(/href="\/pages\/winter" aria-current="page"/);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("names itself when the page has no title of its own", () => {
    expect(render([{ tag: "p", children: ["Words"] }])).toContain('<h1 class="sr-only">Winter</h1>');
  });

  it("keeps links inside the store or marks them as leaving it, and shows only files the store has", () => {
    const html = render([
      { tag: "a", attrs: { href: "/about" }, children: ["a"] },
      { tag: "a", attrs: { href: "https://shop.example/" }, children: ["b"] },
      { tag: "img", attrs: { file: FILE, alt: "A bag" } },
      { tag: "img", attrs: { file: "22222222-2222-4222-8222-222222222222", alt: "Gone" } },
    ]);
    expect(html).toContain('href="/t/about"');
    expect(html).toContain('href="https://shop.example/" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain(`src="/media/${FILE}"`);
    expect(html).not.toContain("Gone");
  });

  it("draws nothing that is not listed, even if it was stored", () => {
    const bad = [
      { tag: "script", children: ["alert(1)"] },
      { tag: "p", attrs: { onclick: "alert(1)", style: "position:fixed" }, children: ["Words"] },
      { tag: "a", attrs: { href: "javascript:alert(1)" }, children: ["Link"] },
    ] as unknown as PageNode[];
    const html = render(bad, { css: "</style><script>alert(1)</script>" });
    expect(html).not.toMatch(/alert|onclick|position:fixed/);
    expect(html).toContain("<p>Words</p><a>Link</a>");
  });

  it("boxes the page, so its styles cannot reach over the header or the footer", () => {
    expect(render([{ tag: "p", children: ["Words"] }], { css: ".custom-page p{opacity:1}" })).toContain('<div style="position:relative;isolation:isolate;overflow:clip;contain:layout paint">');
  });

  it("draws its live blocks in the store's own look, and none that has nothing to show", () => {
    const card = { href: "/products/x", title: "Test bag", picture: null, alt: "", price: "EGP 100", compareAt: null, saving: null, from: false, available: true, quickBuy: null };
    const nodes = [{ block: "product", product: FILE }, { block: "discount", discount: FILE }, { block: "video", host: "youtube", video: "abcDEF12345" }, { block: "chat" }] as const satisfies PageNode[];
    const shown: PageBlockView[] = [{ block: "product", card }, { block: "discount", title: "10% off", code: "WINTER10", lines: ["Line"], state: "over" }, { block: "video", src: "https://www.youtube-nocookie.com/embed/abcDEF12345" }];
    const html = render([...nodes], { blocks: Object.fromEntries(shown.map((view, index) => [pageBlockKey(nodes[index]!), view])) });
    expect(html).toContain("EGP 100");
    // A finished offer says so and no longer gives its code.
    expect(html).toContain("[page.offerOver]");
    expect(html).not.toContain("WINTER10");
    expect(html).toMatch(/<details.*<iframe[^>]*loading="lazy"/s);
    expect(html).not.toContain("[page.chat]");
  });

  it("plays one of the store's own videos in a block with the browser's controls, and keeps another host's in its frame", () => {
    const own = { block: "video", file: FILE } as const satisfies PageNode;
    const other = { block: "video", host: "vimeo", video: "123456789" } as const satisfies PageNode;
    expect(pageBlockKey(own)).not.toBe(pageBlockKey(other));
    const html = render([own, other], {
      blocks: {
        [pageBlockKey(own)]: { block: "video", video: { src: `/media/${FILE}/video`, poster: { src: `/media/${FILE}`, width: 270, height: 480 }, width: 720, height: 1280 } },
        [pageBlockKey(other)]: { block: "video", src: "https://player.vimeo.com/video/123456789?dnt=1" },
      },
    });
    const video = /<video[^>]*>/.exec(html)![0];
    for (const part of [`src="/media/${FILE}/video"`, `poster="/media/${FILE}"`, 'preload="none"', 'controls=""', 'width="720"', 'height="1280"']) expect(video, part).toContain(part);
    // It has its own controls, so nothing is doubled for a page with no script.
    expect(html).not.toContain("<noscript>");
    expect(html).toContain("aspect-ratio:720 / 1280");
    expect(html).toMatch(/<details.*<iframe[^>]*src="https:\/\/player\.vimeo\.com/s);
  });
});

it("knows a custom page's address, and nothing else under it", () => {
  expect(customSlugOf("/pages/winter-sale")).toBe("winter-sale");
  expect(customSlugOf("/pages/winter-sale/")).toBe("winter-sale");
  for (const path of ["/pages", "/pages/", "/pages/Winter", "/pages/a/b", "/pages/..", "/winter", "/x/pages/a"]) expect(customSlugOf(path), path).toBeNull();
});
