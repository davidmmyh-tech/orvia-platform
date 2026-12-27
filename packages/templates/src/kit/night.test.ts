import { describe, expect, it } from "vitest";
import { litNightColors, nightColors, nightOf } from "./night.ts";
import { contrast, resolveTheme, TEXT_CONTRAST, themeSchema } from "./theme.ts";

const facts = (main: string | null) => ({ colors: { main, accent: null, background: null, text: null }, fonts: { heading: null, body: null } });

/** The dark templates' background and main colour (docs/features/sites/templates.md). */
describe("the night", () => {
  it("is the store's own main colour deep in the dark, unless the merchant set a background", () => {
    expect(nightColors(themeSchema.parse({}), facts("#6B2F4B")).colors.background).toBe(nightOf("#6B2F4B"));
    const own = themeSchema.parse({ colors: { background: "#FFFFFF" } });
    expect(nightColors(own, facts("#6B2F4B"))).toBe(own);
    expect(litNightColors(own, facts("#6B2F4B"))).toBe(own);
  });

  it("lights a main colour too dark to read on it, and leaves alone one that reads", () => {
    for (const main of ["#6B2F4B", "#0B1B3A", "#000000", null]) {
      const { colors, link } = resolveTheme(litNightColors(themeSchema.parse({}), facts(main)), facts(main));
      expect(contrast(colors.main, colors.background)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(link).toBe(colors.main);
    }
    expect(litNightColors(themeSchema.parse({}), facts("#D9A441")).colors.main).toBe("#D9A441");
  });
});
