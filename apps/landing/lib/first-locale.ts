import { isLocale, type Locale } from "@orvistra/content";

/**
 * Which language a visitor's first page is in (plan 14, decided 2026-12-20): the switch's choice
 * when they made one (the locale cookie), else the browser's: Arabic when it ranks Arabic above
 * English, English otherwise. The visitor's country decides nothing. Pure: the proxy calls it.
 */
export function firstLocale(chosen: string | undefined, acceptLanguage: string | null): Locale {
  if (chosen && isLocale(chosen)) return chosen;
  return browserLocale(acceptLanguage);
}

/**
 * The first of our languages in the browser's list, by its weights (`ar-EG, en;q=0.8` is Arabic;
 * `fr, en;q=0.9, ar;q=0.8` is English). None of ours, or no header (most crawlers): English.
 */
export function browserLocale(acceptLanguage: string | null): Locale {
  let best: { locale: Locale; q: number } | null = null;
  for (const part of (acceptLanguage ?? "").split(",")) {
    const [tag = "", ...params] = part.trim().split(";");
    const primary = tag.trim().toLowerCase().split("-")[0] ?? "";
    if (!isLocale(primary)) continue;
    const weight = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    const q = weight ? Number(weight.slice(2)) : 1;
    if (!Number.isFinite(q) || q <= 0) continue;
    // Equal weights keep the browser's order.
    if (!best || q > best.q) best = { locale: primary, q };
  }
  return best?.locale ?? "en";
}
