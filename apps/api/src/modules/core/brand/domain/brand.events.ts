/** Log event names for brand colours and fonts (backend-logging skill). Ids only: names and values are never logged. */
export const BrandEvent = {
  fontsSaved: "brand.fonts_saved",
  colorSaved: "brand.color_saved",
  colorRemoved: "brand.color_removed",
  colorsFromLogo: "brand.colors_from_logo",
} as const;
