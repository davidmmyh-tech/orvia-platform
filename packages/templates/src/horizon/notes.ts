import type { SettingNote } from "../kit/fields.ts";
import { siteNotes } from "../kit/site-content.ts";
import { themeNotes } from "../kit/theme-fields.ts";

/**
 * What the fill action is told about each of Horizon's settings: what it is for, where its value
 * comes from, and how it should read. One note per setting; a test fails when a setting has none.
 */
const sectionSwitch = (section: string): SettingNote => ({ purpose: `Whether the ${section} section is on the home page.`, source: "designer", style: "On when the brief gives enough to fill it well. Off rather than a section padded with general words." });

export const horizonNotes: Record<string, SettingNote> = {
  ...siteNotes,
  ...themeNotes,
  "theme.colors.background": {
    purpose: "The page's background. Left empty, Horizon draws a night background, a very dark shade of the main colour, which its scenes are made for.",
    source: "designer",
    style: 'Keep null for the night background. Set a hex code such as "#F7F3EE" only when the brief asks for a light, daytime store.',
  },
  "theme.colors.text": {
    purpose: "The colour of text on the background. Left empty: light text on the night background.",
    source: "designer",
    style: "Keep null unless the background was set; then dark on a light one. It must be easy to read (contrast of at least 4.5 to 1).",
  },
  "header.showName": { purpose: "Whether the store's name is written beside its logo.", source: "designer", style: "On, unless the brief says the logo already spells the name." },
  "footer.note": { purpose: "One line at the foot of every page.", source: "brief", style: "A short promise or the place the business works from. Under 100 characters. May stay empty." },

  "home.hero.title": { purpose: "The first words a visitor reads, large and widely spaced over the opening scene.", source: "brief", style: "One to three words: the store's name, or the one idea it stands for. Under 24 characters, no full stop. Empty shows the store's name." },
  "home.hero.text": { purpose: "One sentence under the title.", source: "brief", style: "What the store offers and why it is worth it, in the brief's voice. Under 140 characters. No claim the brief does not make." },
  "home.hero.picture": {
    purpose: "The opening scene, wide (16 by 10), behind the title: the far layer of the scene, and its one picture when there are no others.",
    source: "brand",
    style: "A wide, quiet landscape or setting the brand belongs to, dark toward the top so the title reads over it, with a clear horizon in its lower half. No text, no logo, no person close up.",
  },
  "home.hero.rise": { purpose: "The scene's middle layer: a subject with a see-through background that climbs from behind the near layer's horizon as the page scrolls.", source: "merchant", style: "Uploaded by the merchant. Never set it." },
  "home.hero.front": { purpose: "The scene's near layer: the ground in front, with a see-through sky, that comes up into place under the title.", source: "merchant", style: "Uploaded by the merchant. Never set it." },
  "home.hero.mark": { purpose: "A short line in the corner of the opening scene.", source: "brief", style: "Where the business is and since when, as the brief says it: a place and a year, or a coordinate. Under 40 characters. Empty when the brief gives neither." },
  "home.hero.move": { purpose: "Whether the opening scene and the collection move as the page scrolls.", source: "designer", style: "On, unless the brief asks for a very still, quiet store." },


  "home.products.show": { purpose: "Whether the first of the store's products are on the home page.", source: "designer", style: "On: what the store sells is what its home page is for. Off only when the brief says the store sells nothing online." },
  "home.products.title": { purpose: "The title above the products on the home page.", source: "brief", style: "Two or three words. Under 40 characters." },

  "home.route.show": sectionSwitch("route"),
  "home.route.title": { purpose: "The title of the route from where the product begins to the buyer's door, drawn as a line as the page scrolls.", source: "brief", style: "Under 40 characters." },
  "home.route.figure.value": { purpose: "One number beside the route, large.", source: "brief", style: 'Only a number the brief states, written as it is read ("600 km", "48 h", "12"). Never worked out or invented. Empty when the brief gives none.' },
  "home.route.figure.label": { purpose: "What that number counts, under it.", source: "brief", style: "Under 60 characters. Empty when the number is." },
  "home.route.steps": { purpose: "Three to six steps from where the product begins to the buyer: where it is made or grown, how it is made, how it is packed, how it is delivered.", source: "brief", style: "In order. Only steps the brief states. Never invent a time, a place or a promise." },
  "home.route.steps[].title": { purpose: "One step, named.", source: "brief", style: "Two to four words." },
  "home.route.steps[].text": { purpose: "That step in one sentence.", source: "brief", style: "Under 120 characters, concrete." },

  "home.closing.show": sectionSwitch("closing"),
  "home.closing.title": { purpose: "The last invitation on the home page, large, over the glow of a horizon.", source: "brief", style: "A question or an invitation. Under 50 characters." },
  "home.closing.text": { purpose: "One line under the closing title.", source: "brief", style: "Under 120 characters." },
  "home.closing.button.label": { purpose: "The words on the closing button.", source: "brief", style: "Two or three words, an action, no punctuation." },
  "home.closing.button.to": { purpose: "Where the closing button leads.", source: "merchant", style: "One of the store's own pages unless the brief names where people buy." },

  "about.title": { purpose: "The About page's title.", source: "brief", style: "Under 40 characters." },
  "about.text": { purpose: "The full story of the business.", source: "brief", style: "Two or three short paragraphs in the brief's voice. Only facts the brief states." },
  "about.picture": { purpose: "A wide picture on the About page.", source: "brand", style: "The place, the material or the making, wide and calm, in the brand's colours and a low light. No recognisable face." },
  "about.values": { purpose: "What the business stands for, as a short numbered list.", source: "brief", style: "Up to four. Leave empty when the brief says nothing of it." },
  "about.values[].title": { purpose: "One value, named.", source: "brief", style: "One to three words." },
  "about.values[].text": { purpose: "What that value means in practice.", source: "brief", style: "One sentence, under 120 characters." },

  "contact.title": { purpose: "The Contact page's title.", source: "brief", style: "Under 40 characters." },
  "contact.text": { purpose: "A line above the ways to reach the business.", source: "brief", style: "Friendly, one or two sentences. Never promise a reply time the brief does not give." },
  "notFound.title": { purpose: "The title of the page shown for an address the store has no page at.", source: "brief", style: "In the brand's voice, under 40 characters. May stay empty: a plain default is shown." },
  "notFound.text": { purpose: "One line under that title, before the way back to the home page.", source: "brief", style: "Kind and short. Never blame the visitor. May stay empty." },
};
