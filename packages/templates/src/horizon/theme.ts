import type { StoreFacts } from "../kit/facts.ts";
import { nightColors } from "../kit/night.ts";
import { type ResolvedTheme, resolveTheme, type ThemeSettings, themeChecks } from "../kit/theme.ts";

/** Horizon's look (docs/features/sites/templates.md, "Horizon"): the store's own colours and fonts, on the kit's night background unless the merchant chose one. */
export const horizonTheme = (theme: ThemeSettings, facts: Pick<StoreFacts, "colors" | "fonts">): ResolvedTheme => resolveTheme(nightColors(theme, facts), facts);
export const horizonChecks = (theme: ThemeSettings, facts: Pick<StoreFacts, "colors" | "fonts">) => themeChecks(nightColors(theme, facts), facts);
