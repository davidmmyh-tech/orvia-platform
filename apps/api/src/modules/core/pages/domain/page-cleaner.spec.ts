import { PAGE_BOUNDS, picturesInPage, templates } from "@orvistra/templates";
import { cleanPage, pageHtml } from "./page-cleaner";

const FILE = "11111111-1111-4111-8111-111111111111";
const clean = (html: string, css = "") => {
  const read = cleanPage(html, css);
  if ("rule" in read) throw new Error(`refused: ${read.rule}`);
  return { html: pageHtml(read.body.tree), css: read.body.css, tree: read.body.tree, removed: read.removed };
};
const refusal = (html: string, css = "") => {
  const read = cleanPage(html, css);
  return "rule" in read ? read.rule : null;
};

/** docs/features/sites/custom-pages.md: the list of what is allowed is the boundary, so these are attacks on it. */
describe("a custom page's HTML", () => {
  it("keeps an ordinary page, its classes renamed", () => {
    expect(clean('<section class="hero big"><h1>Winter</h1><p>Warm &amp; <strong>soft</strong></p><a href="/products">See all</a></section>').html).toBe(
      '<section class="cp-hero cp-big"><h1>Winter</h1><p>Warm &amp; <strong>soft</strong></p><a href="/products">See all</a></section>',
    );
  });

  it.each([
    ["a script", "<p>a</p><script>alert(1)</script>"],
    ["a script in an old browser's spelling", "<p>a</p><SCRIPT/SRC=//evil.example></SCRIPT>"],
    ["a frame", '<p>a</p><iframe src="https://evil.example"></iframe>'],
    ["an object", '<p>a</p><object data="x"></object><embed src="x">'],
    ["a form", '<p>a</p><form action="https://evil.example"><input name="card"></form>'],
    ["head elements", '<p>a</p><meta http-equiv="refresh" content="0"><link rel="stylesheet" href="x"><base href="https://evil.example">'],
    ["a drawing with a script in it", "<p>a</p><svg><script>alert(1)</script><a href='javascript:alert(1)'>x</a></svg>"],
    ["a style hidden in math", "<p>a</p><math><mtext><table><mglyph><style><!--</style><img title='--&gt;&lt;img src=1 onerror=alert(1)&gt;'>"],
    ["a template", "<p>a</p><template><img src=x onerror=alert(1)></template>"],
    ["a comment", "<p>a</p><!--[if IE]><script>alert(1)</script><![endif]-->"],
    ["a style element", "<p>a</p><style>body{display:none}</style>"],
  ])("drops %s, with what is in it", (_, html) => {
    expect(clean(html).html).toBe("<p>a</p>");
  });

  it("reads raw text as a browser does: what is left over is words", () => {
    expect(clean("<p>a</p><noscript><p title='</noscript><img src=x onerror=alert(1)>'></noscript><xmp><script></script></xmp>").html).toBe("<p>a</p>'&gt;");
  });

  it("drops event attributes, inline styles and what is not listed, and says so", () => {
    const { html, removed } = clean('<p onclick="alert(1)" style="position:fixed" data-x="1" contenteditable>a</p>');
    expect(html).toBe("<p>a</p>");
    expect(removed.map((each) => each.name)).toEqual(["onclick", "style", "data-x", "contenteditable"]);
  });

  it.each(["javascript:alert(1)", "JaVaScRiPt:alert(1)", " java\nscript:alert(1)", "data:text/html,x", "vbscript:x", "//evil.example", "/\\evil.example", "http://plain.example", "&#106;avascript:alert(1)"])("keeps the words of a link to %j without its address", (href) => {
    expect(clean(`<a href="${href}">a</a>`).html).toBe("<a>a</a>");
  });

  it("keeps links that are safe, and places in the page", () => {
    for (const href of ["https://shop.example/x?a=1", "mailto:a@example.test", "tel:+201000000000", "/about", "/"]) expect(clean(`<a href="${href}">a</a>`).html).toBe(`<a href="${href}">a</a>`);
    expect(clean('<a href="#sizes">a</a><h2 id="sizes">b</h2>').html).toBe('<a href="#cp-sizes">a</a><h2 id="cp-sizes">b</h2>');
  });

  it("takes a picture by its file only, never from another host", () => {
    const { html, tree, removed } = clean(`<img data-file="${FILE}" src="https://evil.example/x.png" alt="A bag" onerror="alert(1)"><img src="https://evil.example/pixel.gif">`);
    expect(html).toBe(`<img alt="A bag" data-file="${FILE}">`);
    expect(picturesInPage(tree)).toEqual([FILE]);
    expect(removed).toContainEqual({ kind: "picture", name: "https://evil.example/pixel.gif" });
  });

  it("keeps the platform's blocks as names, and nothing typed inside them", () => {
    const { tree } = clean(`<div data-block="product" data-product="${FILE}">Only 5 EGP!</div><div data-block="products" data-count="3"></div><div data-block="video" data-host="youtube" data-video="abcDEF12345"></div><div data-block="chat"></div>`);
    expect(tree).toEqual([{ block: "product", product: FILE }, { block: "products", category: null, count: 3 }, { block: "video", host: "youtube", video: "abcDEF12345" }, { block: "chat" }]);
    expect(clean(`<div data-block="products" data-category="${FILE}" data-count="8"></div>`).tree).toEqual([{ block: "products", category: FILE, count: 8 }]);
    // One of the workspace's own videos, by its file's id; written back, it is the same block.
    const own = clean(`<div data-block="video" data-file="${FILE.toUpperCase()}"></div>`).tree;
    expect(own).toEqual([{ block: "video", file: FILE }]);
    expect(pageHtml(own)).toBe(`<div data-block="video" data-file="${FILE}"></div>`);
    // A block with a file is that file's or nothing: never an address, and never read as another host's video.
    for (const wrong of ['data-block="video" data-file="https://example.test/v.mp4"', 'data-block="video" data-file="" data-host="youtube" data-video="abcDEF12345"', 'data-block="video" data-file="not-an-id"']) expect(clean(`<div ${wrong}></div>`).tree).toEqual([]);
    for (const wrong of ['data-block="product" data-product="1"', 'data-block="video" data-host="evil" data-video="abcDEF12345"', 'data-block="video" data-host="youtube" data-video="../x?y"', 'data-block="products" data-count="900"', 'data-block="script"']) expect(clean(`<div ${wrong}></div>`).tree).toEqual([]);
  });

  it("has one title: the later ones step down", () => {
    expect(clean("<h1>a</h1><h1>b</h1>").html).toBe("<h1>a</h1><h2>b</h2>");
  });

  it("is refused whole when it is too long, too deep or too much", () => {
    expect(refusal("a".repeat(PAGE_BOUNDS.html + 1))).toBe("too_long");
    expect(refusal("", "a".repeat(PAGE_BOUNDS.css + 1))).toBe("too_long");
    expect(refusal("<div>".repeat(PAGE_BOUNDS.depth + 1))).toBe("too_deep");
    expect(refusal("<div>".repeat(15_000))).toBe("too_deep");
    expect(refusal("<br>".repeat(PAGE_BOUNDS.nodes + 1))).toBe("too_many_nodes");
    expect(refusal(`<img data-file="${FILE}">`.repeat(PAGE_BOUNDS.pictures + 1))).toBe("too_many_pictures");
    expect(refusal('<div data-block="chat"></div>'.repeat(PAGE_BOUNDS.blocks + 1))).toBe("too_many_blocks");
  });
});

describe("a custom page's style sheet", () => {
  const css = (source: string) => clean("", source).css;

  it("puts every rule under the page, its names the page's own", () => {
    expect(css(".hero > h2, #top a:hover{color:var(--s-main);padding:1rem 2rem}")).toBe(".custom-page .cp-hero>h2,.custom-page #cp-top a:hover{color:var(--s-main);padding:1rem 2rem}");
    expect(css("@media (max-width:640px){.hero{display:block}}")).toBe("@media (max-width:640px){.custom-page .cp-hero{display:block}}");
  });

  it.each(["body{opacity:1}", "html{opacity:1}", ":root{opacity:1}", "header{opacity:1}", "[href]{opacity:1}", ":has(a){opacity:1}", ":is(body){opacity:1}", "::part(x){opacity:1}", ".custom-page{margin:-100px}", ".custom-page + a{opacity:1}", "> a{opacity:1}", ".a\\:b{opacity:1}", ".a:not(body){opacity:1}"])("drops the rule %j", (rule) => {
    expect(css(rule)).toBe("");
  });

  it.each([
    "position:fixed", "position:sticky", "position:FIXED", "position:f\\69xed", "background:url(https://evil.example/x)", "background:u\\72l(https://evil.example/x)", 'background:image-set("https://evil.example/x" 1x)', "background-image:src('x')", "width:expression(alert(1))", "behavior:url(x)", "-moz-binding:url(x)",
    "color:red", "color:White", "color:#fff", "color:rgb(1,2,3)", "background:linear-gradient(red,var(--s-bg))", "border:1px solid black", "color:var(--other)", "color:var(--s-main,url(https://evil.example))", "--s-main:red", "font-family:Evil", "animation:x 1s", "color:attr(href)", "content:url(x)", 'content:"</style><script>alert(1)</script>"', 'content:"\\3c/style>"', "all:unset",
  ])("drops the style %j", (style) => {
    expect(css(`.a{${style}}`)).toBe("");
  });

  it("keeps the store's own colours and fonts, and tints of them", () => {
    for (const style of ["color:var(--s-ink)", "background:linear-gradient(var(--s-main),transparent)", "border:1px solid currentcolor", "box-shadow:0 1px 2px color-mix(in srgb,var(--s-ink) 20%,transparent)", "font-family:var(--s-font-heading)"]) expect(css(`.a{${style}}`)).toBe(`.custom-page .cp-a{${style}}`);
  });

  it("drops at-rules other than media, and what is nested in a rule", () => {
    for (const rule of ["@import url(https://evil.example/x.css);", "@font-face{font-family:x;src:url(x)}", "@keyframes x{from{opacity:0}}", "@charset 'x';", "@layer a{.a{opacity:1}}", "@supports (display:grid){.a{opacity:1}}", "@media (width<9px){.a{opacity:1}}"]) expect(css(rule)).toBe("");
    expect(css(".a{opacity:1;& body{opacity:0}}")).toBe(".custom-page .cp-a{opacity:1}");
  });

  it("never ends its style element, however it is broken", () => {
    for (const source of ["</style><script>alert(1)</script>", ".a{opacity:1", ".a{opacity:1}</style>", "<!-- .a{opacity:1} -->", '.a{content:"\n</style>', "/* </style> */ .a{opacity:1}", ".a{opacity:1}}</style>.b{opacity:1}"]) expect(css(source)).not.toMatch(/[<\\]/);
  });

  it("writes sides as start and end, so the page is right in Arabic too", () => {
    expect(css(".a{margin-left:1rem;right:0;text-align:left;border-top-left-radius:4px;float:right}")).toBe(".custom-page .cp-a{margin-inline-start:1rem;inset-inline-end:0;text-align:start;border-start-start-radius:4px;float:inline-end}");
  });

  it("refuses nesting made to exhaust the reader, or reads it to nothing", () => {
    const read = cleanPage("", `.a{width:${"(".repeat(40_000)}`);
    expect("rule" in read ? read.rule : read.body.css).toMatch(/^(unreadable)?$/);
  });
});

it("keeps every template's ready sections whole, but for what the person has yet to choose", () => {
  for (const template of Object.values(templates))
    for (const section of template.customPage.sections)
      for (const language of ["en", "ar"] as const) {
        const { removed, tree } = clean(section.html[language]);
        expect({ section: section.key, tree: tree.length, removed: removed.filter(({ kind }) => kind !== "block" && kind !== "picture") }).toEqual({ section: section.key, tree: 1, removed: [] });
      }
});

it("cleans a stored page to the same page", () => {
  const first = clean(`<header class="top"><h1 id="t">A &lt;b&gt;</h1></header>\n<table>\n<tr><td colspan="2">x</td></tr>\n</table><img data-file="${FILE}" alt='"q"'><div data-block="products"></div> a <!-- x --> b`, ".top{left:0}@media (min-width:1px){#t{opacity:1}}");
  const again = clean(first.html, first.css);
  expect({ tree: again.tree, css: again.css, removed: again.removed }).toEqual({ tree: first.tree, css: first.css, removed: [] });
});
