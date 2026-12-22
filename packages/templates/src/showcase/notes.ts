import type { SettingNote } from "../kit/fields.ts";
import { siteNotes } from "../kit/site-content.ts";
import { themeNotes } from "../kit/theme-fields.ts";

/** What the fill action is told about each of Showcase's settings: what it is for, where its value comes from, and how it should read. */
const sectionSwitch = (section: string): SettingNote => ({ purpose: `Whether the ${section} section is on the home page.`, source: "designer", style: "On when the brief gives enough to fill it well. Off rather than a section padded with general words." });

export const showcaseNotes: Record<string, SettingNote> = {
  ...siteNotes,
  ...themeNotes,
  "header.showName": { purpose: "Whether the store's name is written beside its logo.", source: "designer", style: "On, unless the brief says the logo already spells the name." },
  "footer.note": { purpose: "One line at the foot of every page.", source: "brief", style: "A short promise or the place the business works from. Under 100 characters. May stay empty." },

  "home.hero.title": { purpose: "The first words a visitor reads, beside the product itself.", source: "brief", style: "What the one product is or does for the person, in the brief's voice. Under 45 characters, no full stop. Empty shows the product's name." },
  "home.hero.text": { purpose: "One or two sentences under the title.", source: "brief", style: "What makes this product worth having, under 180 characters. Only what the brief says of it." },
  "home.hero.model": { purpose: "The product as a 3D model, turned by the shopper.", source: "merchant", style: "Chosen by the merchant from the models the team made. Never set it." },
  "home.hero.picture": { purpose: "The product alone, square, in the place of its model while it loads.", source: "brand", style: "The product alone on a plain, soft background in the brand's colours, centred, with room around it. No text, no logo, no hands." },
  "home.hero.turn": { purpose: "Whether the model turns a little as the page scrolls past it.", source: "designer", style: "On, unless the brief asks for a very still, quiet store." },

  "home.highlights.show": sectionSwitch("details"),
  "home.highlights.title": { purpose: "The title above the product's details.", source: "brief", style: "Under 30 characters." },
  "home.highlights.items": { purpose: "Two to six facts about the product: what it is made of, its size, how it is used, how it is cared for.", source: "brief", style: "Three is best. Only facts the brief states. Never invent a material, a size, a guarantee or a number." },
  "home.highlights.items[].title": { purpose: "One fact, named.", source: "brief", style: "One to three words." },
  "home.highlights.items[].text": { purpose: "That fact in one sentence.", source: "brief", style: "Under 110 characters, concrete." },

  "home.story.show": sectionSwitch("making"),
  "home.story.title": { purpose: "The title of how the product is made.", source: "brief", style: "Under 40 characters." },
  "home.story.text": { purpose: "How and by whom the product is made, and why it is made that way.", source: "brief", style: "Three to five sentences in the brief's voice. Only facts the brief states." },
  "home.story.picture": { purpose: "A square picture beside that story.", source: "brand", style: "The making: the hands, the tools or the material, close. No recognisable face." },

  "home.buy.title": { purpose: "The title over the product's price, choices and the button that buys it.", source: "brief", style: "An invitation, under 30 characters, no full stop." },

  "home.questions.show": sectionSwitch("questions"),
  "home.questions.title": { purpose: "The title above the questions.", source: "brief", style: "Under 30 characters." },
  "home.questions.items": { purpose: "Questions a buyer asks before ordering, with the answers.", source: "brief", style: "Three to five, only those the brief answers (delivery, care, sizes, gifts). Never invent a time, a price or a promise." },
  "home.questions.items[].question": { purpose: "One question, as a buyer would ask it.", source: "brief", style: "Under 60 characters." },
  "home.questions.items[].answer": { purpose: "Its answer.", source: "brief", style: "One to three sentences, only from the brief." },

  "about.title": { purpose: "The About page's title.", source: "brief", style: "Under 40 characters." },
  "about.text": { purpose: "The story of the business.", source: "brief", style: "One or two short paragraphs in the brief's voice. Only facts the brief states." },
  "about.picture": { purpose: "A wide picture at the top of the About page.", source: "brand", style: "The workshop, the material or the making of the product. No recognisable face." },
  "contact.title": { purpose: "The Contact page's title.", source: "brief", style: "Under 40 characters." },
  "contact.text": { purpose: "A line above the ways to reach the business.", source: "brief", style: "Friendly, one or two sentences. Never promise a reply time the brief does not give." },
  "notFound.title": { purpose: "The title of the page shown for an address the store has no page at.", source: "brief", style: "In the brand's voice, under 40 characters. May stay empty: a plain default is shown." },
  "notFound.text": { purpose: "A line under it.", source: "brief", style: "Under 100 characters, leading back to the product. May stay empty." },
};
