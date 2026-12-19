import { brand, logoShape } from "@orvistra/brand";
import { createTranslator, dirFor, type Locale, storefrontMessages } from "@orvistra/i18n";

/**
 * The pages a visitor sees when the proxy has no store's page to show
 * (docs/features/sites/publishing.md): no store at the address (one that is not published
 * included), a store that is unavailable (its plan ended), the lookup down, a preview link that
 * does not work. No store is known, or none may be shown, so these are the platform's own pages,
 * in Orvistra's identity; a store's own "not found" page is its template's
 * (docs/features/sites/templates.md). Whole documents with nothing to load, written by the proxy
 * itself, so they need no store, no API and no cache. Pure.
 */
export const NOTICES = ["noStore", "unavailable", "down", "noPreview", "tooMany"] as const;
export type Notice = (typeof NOTICES)[number];

/** Arabic when it is the language the browser asks for first, English otherwise: no store is known whose language could decide. */
export function noticeLocale(acceptLanguage: string | null | undefined): Locale {
  const first = (acceptLanguage ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  return first === "ar" || first.startsWith("ar-") ? "ar" : "en";
}

const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Orvistra's own values, by their token's name in `@orvistra/brand/tokens.css`. A page written as text
 * cannot load that stylesheet, so they are repeated here; `notice-page.test.ts` reads the
 * stylesheet and fails when one differs.
 */
export const NOTICE_TOKENS = {
  light: { ground: "#f8f7fc", surface: "#ffffff", border: "#e7e5f0", ink: "#0f1222", muted: "#4a4f66", "blue-text": "#2f5bff", "tone-info-bg": "#e6ecff" },
  dark: { ground: "#0b0d19", surface: "#121527", border: "#262a40", ink: "#f4f3fa", muted: "#a9adc4", "blue-text": "#8fa8ff", "tone-info-bg": "#1c2c66" },
  shared: { "blue-deep": "#1e40d6", yellow: "#ffc83d", "radius-panel": "20px", "radius-control": "10px", "heading-tracking": "-0.03em" },
  fonts: {
    display: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif',
    body: '"Inter", ui-sans-serif, system-ui, sans-serif',
    arabic: '"IBM Plex Sans Arabic", ui-sans-serif, system-ui, sans-serif',
  },
} as const;

const vars = (values: Record<string, string>): string =>
  Object.entries(values)
    .map(([name, value]) => `--${name}:${value}`)
    .join(";");

const { light, dark, shared, fonts } = NOTICE_TOKENS;
const STYLE = [
  `:root{color-scheme:light dark;${vars(light)};${vars(shared)}}`,
  `@media (prefers-color-scheme:dark){:root{${vars(dark)}}}`,
  `*{box-sizing:border-box}`,
  `body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;background:var(--ground);color:var(--ink);font-family:${fonts.body};line-height:1.6;-webkit-font-smoothing:antialiased}`,
  `:lang(ar) body,:lang(ar) h1,:lang(ar) .name,:lang(ar) .code{font-family:${fonts.arabic};letter-spacing:0}`,
  `main{width:100%;max-width:30rem;padding:2.5rem 2rem;border:1px solid var(--border);border-radius:var(--radius-panel);background:var(--surface);text-align:center}`,
  `.brand{display:inline-flex;align-items:center;gap:.625rem;margin-bottom:2rem}`,
  `.tile{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--blue-deep)}`,
  `.name{font-family:${fonts.display};font-weight:700;font-size:1.25rem;letter-spacing:var(--heading-tracking)}`,
  `.code{display:inline-block;margin:0 0 1rem;padding:.25rem .75rem;border-radius:var(--radius-control);background:var(--tone-info-bg);color:var(--blue-text);font-family:${fonts.display};font-weight:600;font-size:.8125rem;font-variant-numeric:tabular-nums}`,
  `h1{margin:0 0 .75rem;font-family:${fonts.display};font-weight:600;font-size:1.625rem;line-height:1.25;letter-spacing:var(--heading-tracking);text-wrap:balance}`,
  `p{margin:0;color:var(--muted);text-wrap:pretty}`,
].join("");

/** The mark on its tile, as the identity draws it at this size (`LogoTile` in `@orvistra/brand`): a white ring and the yellow dot. */
const LOGO = `<span class="tile" aria-hidden="true"><svg viewBox="${logoShape.viewBox}" width="23" height="23" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"><path d="${logoShape.ring}"/><circle cx="${String(logoShape.dot.cx)}" cy="${String(logoShape.dot.cy)}" r="1.8" fill="${shared.yellow}" stroke="none"/></svg></span>`;

/** The status each notice is sent with (`lib/request-path.ts` decides it); shown so the page says plainly what happened. */
const CODES: Record<Notice, string> = { noStore: "404", noPreview: "404", unavailable: "503", down: "503", tooMany: "429" };

export function noticePage(notice: Notice, locale: Locale): string {
  const t = createTranslator(storefrontMessages, locale);
  const title = escapeHtml(t(`storefront.notice.${notice}.title`));
  const text = escapeHtml(t(`storefront.notice.${notice}.text`));
  const name = escapeHtml(locale === "ar" ? brand.nameAr : brand.name);
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>${STYLE}</style>`;
  const body = `<main data-notice="${notice}"><div class="brand">${LOGO}<span class="name">${name}</span></div><div><span class="code" dir="ltr">${CODES[notice]}</span></div><h1>${title}</h1><p>${text}</p></main>`;
  return `<!doctype html><html lang="${locale}" dir="${dirFor(locale)}"><head>${head}</head><body>${body}</body></html>`;
}
