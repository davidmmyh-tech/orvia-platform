import { FONT_CHOICES } from "@/modules/core/brand/brand.module";
import { fontsFrom, LOGO_FONTS_SYSTEM } from "./logo-fonts-rules";

describe("fonts suggested from the logo", () => {
  it("offers the model the brand's own list, and nothing else", () => {
    for (const font of FONT_CHOICES) expect(LOGO_FONTS_SYSTEM).toContain(font);
  });

  it("keeps a name only when it is a font of the list, whatever its case", () => {
    expect(fontsFrom('Here: {"heading": "cairo", "body": " Tajawal "}')).toEqual({ heading: "Cairo", body: "Tajawal" });
    expect(fontsFrom('{"heading": "Helvetica", "body": "Rubik"}')).toEqual({ heading: null, body: "Rubik" });
    expect(fontsFrom('{"heading": "Helvetica", "body": 3}')).toBeNull();
    expect(fontsFrom("Cairo and Tajawal")).toBeNull();
  });
});
