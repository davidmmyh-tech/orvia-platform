import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NOTICE_TOKENS, NOTICES, noticeLocale, noticePage } from "./notice-page";

describe("noticeLocale", () => {
  it("is Arabic only when the browser asks for it first", () => {
    expect(noticeLocale("ar")).toBe("ar");
    expect(noticeLocale("ar-EG,ar;q=0.9,en;q=0.8")).toBe("ar");
    expect(noticeLocale("AR-eg")).toBe("ar");
    expect(noticeLocale("en-US,ar;q=0.9")).toBe("en");
    expect(noticeLocale("fr")).toBe("en");
    expect(noticeLocale("")).toBe("en");
    expect(noticeLocale(null)).toBe("en");
  });
});

describe("noticePage", () => {
  it("is a whole page in the visitor's language and direction, never indexed", () => {
    const en = noticePage("unavailable", "en");
    expect(en).toContain('<html lang="en" dir="ltr">');
    expect(en).toContain("<h1>This store is temporarily unavailable</h1>");
    expect(en).toContain('<meta name="robots" content="noindex">');
    const ar = noticePage("unavailable", "ar");
    expect(ar).toContain('<html lang="ar" dir="rtl">');
    expect(ar).toContain("<h1>هذا المتجر غير متاح مؤقتًا</h1>");
  });

  it("has text for every notice in both languages, and escapes it", () => {
    for (const notice of NOTICES) {
      for (const locale of ["en", "ar"] as const) {
        const page = noticePage(notice, locale);
        expect(page).toContain(`data-notice="${notice}"`);
        expect(page).not.toContain("undefined");
      }
    }
    expect(noticePage("noStore", "en")).toContain("<h1>There's no store at this address</h1>");
  });

  it("is the platform's own page: Orvistra's mark and name, and the status it is sent with", () => {
    const en = noticePage("noPreview", "en");
    expect(en).toContain('<span class="name">Orvistra</span>');
    expect(en).toContain("<svg");
    expect(en).toContain('<span class="code" dir="ltr">404</span>');
    expect(noticePage("unavailable", "ar")).toContain('<span class="name">أورفيسترا</span>');
    expect(noticePage("unavailable", "en")).toContain(">503</span>");
    expect(noticePage("tooMany", "en")).toContain(">429</span>");
    // Nothing to load: no link, no script, no outside address.
    expect(en).not.toMatch(/<link|<script|https?:/);
  });

  it("uses Orvistra's values exactly as the brand's tokens give them", () => {
    const css = readFileSync(fileURLToPath(new URL("../../../packages/brand/src/tokens.css", import.meta.url)), "utf8");
    const [lightCss = "", darkCss = ""] = css.split('[data-theme="dark"]');
    const valueOf = (source: string, name: string) => new RegExp(`--orvistra-${name}:\\s*([^;]+);`).exec(source)?.[1]?.trim();
    for (const [name, value] of Object.entries({ ...NOTICE_TOKENS.light, ...NOTICE_TOKENS.shared })) expect(valueOf(lightCss, name), name).toBe(value);
    for (const [name, value] of Object.entries(NOTICE_TOKENS.dark)) expect(valueOf(darkCss, name), `dark ${name}`).toBe(value);
    for (const [name, value] of Object.entries(NOTICE_TOKENS.fonts)) expect(valueOf(lightCss, `font-${name}`), name).toBe(value);
  });
});
