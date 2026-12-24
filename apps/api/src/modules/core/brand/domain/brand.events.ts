/** Log event names for brand colours and fonts (backend-logging skill). Ids only: names and values are never logged. */
export const BrandEvent = {
  fontsSaved: "brand.fonts_saved",
  colorSaved: "brand.color_saved",
  colorRemoved: "brand.color_removed",
  colorsFromLogo: "brand.colors_from_logo",
  fontsFromLogo: "brand.fonts_from_logo",
  fontsFromLogoFailed: "brand.fonts_from_logo_failed",
  logoRedrawn: "brand.logo_redrawn",
  logoRedrawFailed: "brand.logo_redraw_failed",
} as const;
