import { describe, expect, it } from "vitest";
import { readCanvasCss } from "./canvas-css";
import { fontFaces } from "./canvas-look";
import {
  chosen,
  controlsFor,
  isBlockEmpty,
  kindOf,
  readVideo,
  videoAddress,
} from "./element-rules";

describe("what an element is and may change", () => {
  it("names an element by what it is for the person", () => {
    expect(kindOf("section", [], {})).toBe("section");
    expect(kindOf("a", ["cp-btn"], {})).toBe("button");
    expect(kindOf("a", [], {})).toBe("link");
    expect(kindOf("h2", [], {})).toBe("heading");
    expect(kindOf("div", [], { "data-block": "products" })).toBe("block");
    expect(kindOf("div", [], {})).toBe("box");
  });

  it("shows the choice an element has, and none for a style that is not one of them", () => {
    const [ground, align] = controlsFor("section");
    const element = (classes: string[], style: Record<string, string>) => ({
      tag: "section",
      classes,
      style,
    });
    expect(chosen(ground!, element([], {}))).toBe("plain");
    expect(chosen(ground!, element(["cp-strong"], {}))).toBe("strong");
    expect(chosen(align!, element([], {}))).toBe("start");
    expect(chosen(align!, element([], { "text-align": "center" }))).toBe("center");
    expect(chosen(align!, element([], { "text-align": "justify" }))).toBe("");
    // Its section's place, where it has none of its own.
    expect(chosen(align!, { ...element([], {}), align: "center" })).toBe("center");
    const size = controlsFor("heading").find(({ key }) => key === "size")!;
    expect(
      chosen(size, { tag: "h1", classes: [], style: { "font-size": "clamp(2.5rem,7vw,4.5rem)" } }),
    ).toBe("large");
  });

  it("every colour offered is one of the store's own", () => {
    for (const kind of ["section", "heading", "text", "button", "picture", "box"] as const)
      for (const control of controlsFor(kind).filter(({ key }) => key === "color"))
        for (const choice of control.choices)
          if ("style" in choice && choice.style)
            expect(choice.style).toMatch(/^var\(--s-[a-z-]+\)$/);
  });

  it("reads a video's address as people copy it, and no other site's", () => {
    for (const address of [
      "https://www.youtube.com/watch?v=abcDEF12345&t=3",
      "https://youtu.be/abcDEF12345",
      "https://m.youtube.com/shorts/abcDEF12345",
    ])
      expect(readVideo(address), address).toEqual({ host: "youtube", video: "abcDEF12345" });
    expect(readVideo("https://vimeo.com/channels/x/123456789")).toEqual({
      host: "vimeo",
      video: "123456789",
    });
    for (const address of [
      "",
      "abcDEF12345",
      "https://example.test/watch?v=abcDEF12345",
      "https://youtube.com.example.test/watch?v=abcDEF12345",
      "https://www.youtube.com/@channel",
    ])
      expect(readVideo(address), address).toBeNull();
    expect(readVideo(videoAddress("youtube", "abcDEF12345"))).toEqual({
      host: "youtube",
      video: "abcDEF12345",
    });
  });

  it("knows a block that waits for a choice", () => {
    expect(isBlockEmpty({ "data-block": "product" })).toBe(true);
    expect(isBlockEmpty({ "data-block": "products", "data-count": "4" })).toBe(false);
    expect(isBlockEmpty({ "data-block": "chat" })).toBe(false);
    // A video shows one of the workspace's own (its file) or another host's.
    expect(isBlockEmpty({ "data-block": "video" })).toBe(true);
    expect(isBlockEmpty({ "data-block": "video", "data-host": "youtube", "data-video": "abcDEF12345" })).toBe(false);
    expect(isBlockEmpty({ "data-block": "video", "data-file": "00000000-0000-4000-8000-0000000000a1" })).toBe(false);
  });
});

describe("a page's sheet on the canvas", () => {
  it("keeps a shorthand written with a variable, and drops the page's own scope so a choice made here wins", () => {
    expect(
      readCanvasCss(
        ".custom-page .cp-x,.custom-page #cp-y{background:var(--s-main);padding:1rem 2rem}\n@media (min-width:600px){.custom-page .cp-x:hover{opacity:.5}}",
      ),
    ).toEqual([
      {
        selectors: [".cp-x", "#cp-y"],
        style: { background: "var(--s-main)", padding: "1rem 2rem" },
      },
      {
        selectors: [".cp-x:hover"],
        style: { opacity: ".5" },
        atRule: "media",
        params: "(min-width:600px)",
      },
    ]);
    // A rule about the page's direct children needs the scope to mean anything.
    expect(readCanvasCss(".custom-page>section{gap:1rem}")[0]!.selectors).toEqual([
      ".custom-page>section",
    ]);
    expect(readCanvasCss("")).toEqual([]);
  });

  it("takes the store's fonts from this page's sheets with whole addresses, and no other font", () => {
    const face = (family: string) => ({
      cssText: `@font-face { font-family: "${family}"; src: url("./files/${family}.woff2"); }`,
      style: { getPropertyValue: () => `"${family}"` },
    });
    const sheet = {
      href: "https://app.example.test/assets/a.css",
      cssRules: [face("Cairo"), face("Amiri"), { cssText: "p { color: red; }" }],
    } as unknown as CSSStyleSheet;
    expect(fontFaces(["Cairo", null], [sheet])).toBe(
      '@font-face { font-family: "Cairo"; src: url("https://app.example.test/assets/files/Cairo.woff2"); }',
    );
  });
});
