import type { TemplateDefinition } from "../kit/template.ts";
import { ALL_USES } from "../kit/uses.ts";
import { HORIZON_PAGE_CSS, HORIZON_PAGE_INSTRUCTIONS, horizonSections } from "./custom-page.ts";
import { horizonDemo } from "./demo.ts";
import { horizonFields, horizonGroups } from "./fields.ts";
import { horizonNotes } from "./notes.ts";
import { HORIZON_KEY, HORIZON_VERSION, type HorizonSettings, horizonSchema } from "./schema.ts";
import { horizonChecks, horizonTheme } from "./theme.ts";

/**
 * A store whose small collection has a story (decided 2026-12-22): on a night background, the home
 * page opens on a scene of layered pictures that moves with the scroll, passes its first products
 * sideways, draws the route to the buyer and closes on a horizon's glow.
 */
export const horizon: TemplateDefinition<HorizonSettings> = {
  key: HORIZON_KEY,
  version: HORIZON_VERSION,
  name: { en: "Horizon", ar: "الأفق" },
  summary: {
    en: "A story told as shoppers scroll: a moving opening scene, your collection passing sideways and the road it takes to them, on a night background.",
    ar: "حكاية بتتحكي وانت نازل في الصفحة: مشهد بداية بيتحرّك، ومجموعتك بتعدّي بالعرض، والطريق اللي بتمشيه لحد الزبون، على خلفية ليلي.",
  },
  productTypes: [
    { en: "Perfumes and oils", ar: "بارفانات وزيوت عطرية" },
    { en: "Coffee and tea", ar: "قهوة وشاي" },
    { en: "Jewellery and watches", ar: "مجوهرات وساعات" },
    { en: "Skincare", ar: "منتجات العناية بالبشرة" },
  ],
  uses: ALL_USES,
  forDesigner:
    "Horizon's pages are on a night background (a very dark shade of the main colour) with light text, unless a background is set. Its home page has, in order: an opening scene that fills the screen, the title large in widely spaced capitals with one sentence and a link to the products under it, over a wide picture (with two optional see-through layers uploaded by the merchant: a ground in front that comes up into place, and a subject that climbs from behind it as the page scrolls) and a short line in its corner; the collection: its title and a link to all the products beside the store's first six products (each a tall picture, a number, its name and its price, leading to its page), passing sideways as the page scrolls; the route, numbered steps on a line drawn as the page scrolls, beside one large number and what it counts; and a closing invitation with a button over the glow of a horizon. Each section after the opening can be switched off, and a step with no title is not shown. Its About page has a title, a text, a wide picture and a numbered list of values.",
  look:
    "Horizon is a night: a very dark background with light text, large titles in widely spaced capitals, a lot of space, hairlines in place of boxes and the glow of a horizon. Pictures in this look are dark and atmospheric: low light, deep shadows and one lit subject, a wide scene with a clear horizon line where a scene is shown, and dark edges, so a picture sits on the night background without a bright border.",
  schema: horizonSchema,
  groups: horizonGroups,
  fields: horizonFields,
  notes: horizonNotes,
  customPage: { css: HORIZON_PAGE_CSS, sections: horizonSections, instructions: HORIZON_PAGE_INSTRUCTIONS },
  demo: horizonDemo,
  theme: (settings, facts) => horizonTheme(settings.theme, facts),
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => horizonChecks(settings.theme, facts),
};
