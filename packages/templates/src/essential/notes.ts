import type { SettingNote } from "../kit/fields.ts";
import { siteNotes } from "../kit/site-content.ts";

/**
 * What the fill action (plan 10, stage 6) is told about each of Essential's settings: what it is
 * for, where its value comes from, and how it should read. One note per setting; a test fails
 * when a setting has none.
 */
const look = (purpose: string): SettingNote => ({ purpose, source: "brand", style: "Leave empty unless the brand kit has no value for it." });
const sectionSwitch = (section: string): SettingNote => ({ purpose: `Whether the ${section} section is on the home page.`, source: "designer", style: "On when the brief gives enough to fill it well. Off rather than a section padded with general words." });
const buttonLabel = (where: string): SettingNote => ({ purpose: `The words on the button in ${where}.`, source: "brief", style: "Two or three words, an action, no punctuation." });
const buttonTo = (where: string): SettingNote => ({ purpose: `Where the button in ${where} leads.`, source: "merchant", style: "One of the store's own pages unless the brief names where people buy." });

export const essentialNotes: Record<string, SettingNote> = {
  ...siteNotes,
  "theme.colors.main": look("The colour of buttons and links."),
  "theme.colors.accent": look("A second colour for small marks: the announcement line, a highlight's number."),
  "theme.colors.background": look("The page's background."),
  "theme.colors.text": look("The colour of text on the background."),
  "theme.headingFont": look("The font of titles."),
  "theme.bodyFont": look("The font of running text."),
  "theme.corners": { purpose: "How rounded buttons, pictures and cards are.", source: "brand", style: "Sharp for formal and luxury brands, round for playful ones, soft otherwise." },
  "header.showName": { purpose: "Whether the store's name is written beside its logo.", source: "merchant", style: "Off when the logo already spells the name." },
  "footer.note": { purpose: "One line at the foot of every page.", source: "brief", style: "A short promise or the place the business works from. Under 100 characters. May stay empty." },

  "home.hero.title": { purpose: "The first words a visitor reads.", source: "brief", style: "What the business offers, in the brief's voice. Under 60 characters, no full stop. Empty shows the store's name." },
  "home.hero.text": { purpose: "One or two sentences under the title.", source: "brief", style: "Who it is for and why it is worth it, in the brief's tones. Under 300 characters. No claim the brief does not make." },
  "home.hero.button.label": buttonLabel("the opening"),
  "home.hero.button.to": buttonTo("the opening"),
  "home.hero.picture": { purpose: "The picture beside the opening words.", source: "brand", style: "A lifestyle or product photo: the product in use, in the brand's colours and light. Never the logo." },
  "home.hero.layout": { purpose: "Whether the opening's text sits beside the picture or above it.", source: "designer", style: "Centered when there is no picture." },

  "home.products.show": { purpose: "Whether the first of the store's products are on the home page.", source: "merchant", style: "On: what the store sells is what its home page is for." },
  "home.products.title": { purpose: "The title above the products on the home page.", source: "brief", style: "Two or three words. Under 40 characters." },

  "home.highlights.show": sectionSwitch("highlights"),
  "home.highlights.title": { purpose: "The title above the highlights.", source: "brief", style: "Under 40 characters." },
  "home.highlights.items": { purpose: "Three to six reasons to buy here.", source: "brief", style: "From what makes the business different in the brief. Three is best. Never invent a guarantee, a delivery time or a number." },
  "home.highlights.items[].title": { purpose: "One reason, named.", source: "brief", style: "Two to four words." },
  "home.highlights.items[].text": { purpose: "That reason in one sentence.", source: "brief", style: "Under 120 characters, concrete." },

  "home.story.show": sectionSwitch("story"),
  "home.story.title": { purpose: "The title of the business's short story on the home page.", source: "brief", style: "Under 40 characters." },
  "home.story.text": { purpose: "A short paragraph on who is behind the store and why.", source: "brief", style: "Three to five sentences in the brief's voice. Only facts the brief states." },
  "home.story.picture": { purpose: "A picture beside the story.", source: "brand", style: "The place or the hands behind the product, or the product in everyday use. No recognisable face." },
  "home.story.button.label": buttonLabel("the story"),
  "home.story.button.to": buttonTo("the story"),

  "home.closing.show": sectionSwitch("closing"),
  "home.closing.title": { purpose: "The last invitation on the home page.", source: "brief", style: "A question or an invitation. Under 50 characters." },
  "home.closing.text": { purpose: "One line under the closing title.", source: "brief", style: "Under 120 characters." },
  "home.closing.button.label": buttonLabel("the closing"),
  "home.closing.button.to": buttonTo("the closing"),

  "about.title": { purpose: "The About page's title.", source: "brief", style: "Under 40 characters." },
  "about.text": { purpose: "The full story of the business.", source: "brief", style: "Two or three short paragraphs in the brief's voice. Only facts the brief states." },
  "about.picture": { purpose: "A picture on the About page.", source: "brand", style: "The workshop, the materials or the making of the product. No recognisable face." },
  "about.values": { purpose: "What the business stands for, as a short list.", source: "brief", style: "Up to four. Leave empty when the brief says nothing of it." },
  "about.values[].title": { purpose: "One value, named.", source: "brief", style: "One to three words." },
  "about.values[].text": { purpose: "What that value means in practice.", source: "brief", style: "One sentence, under 120 characters." },

  "notFound.title": { purpose: "The title of the page shown for an address the store has no page at.", source: "brief", style: "In the brand's voice, under 40 characters. May stay empty: a plain default is shown." },
  "notFound.text": { purpose: "One line under that title, before the way back to the home page.", source: "brief", style: "Kind and short. Never blame the visitor. May stay empty." },
  "contact.title": { purpose: "The Contact page's title.", source: "brief", style: "Under 40 characters." },
  "contact.text": { purpose: "A line above the ways to reach the business.", source: "brief", style: "Friendly, one or two sentences. Never promise a reply time the brief does not give." },
};
