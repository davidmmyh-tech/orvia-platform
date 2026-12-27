import type { SettingNote } from "../kit/fields.ts";
import { siteNotes } from "../kit/site-content.ts";
import { themeNotes } from "../kit/theme-fields.ts";

/** What the Web designer is told about each of Bazaar's settings (docs/features/sites/fill.md). */
const brief = (purpose: string, style: string): SettingNote => ({ purpose, source: "brief", style });
const choice = (purpose: string, style: string): SettingNote => ({ purpose, source: "designer", style });

export const bazaarNotes: Record<string, SettingNote> = {
  ...siteNotes,
  ...themeNotes,
  "header.showName": choice("Whether the store's name is written beside its logo.", "On, unless the brief says the logo already spells the name."),
  "footer.note": brief("One line at the foot of every page.", "What the store is, in one line. Under 100 characters. May stay empty."),

  "home.hero.title": brief("The largest words on the home page, on the main colour.", "What a shopper finds here, across all its sections. Under 45 characters, no full stop. Empty shows the store's name."),
  "home.hero.text": brief("One sentence under the title.", "Names three or four of the kinds of things sold. Under 140 characters. No claim the brief does not make."),
  "home.hero.button": brief("The words on the opening's button. It leads to all the products.", "Two or three words, an action, no punctuation."),
  "home.hero.picture": { purpose: "The picture in a wide arch beside the opening's words, on the main colour.", source: "brand", style: "Several different products of the kinds the store sells, standing together on one plain surface, all whole, seen from the front, with clear space above them. No text, no logo, no people." },

  "home.categories.show": choice("Whether the store's first categories are on the home page as doors, each with a product's picture.", "On. Off only when the brief says the store sells one kind of thing."),
  "home.categories.title": brief("The title above the categories.", "Two to four words. Under 40 characters."),
  "home.offers.show": choice("Whether the products on sale are on the home page. The catalog says which they are, and nothing shows while there are none.", "On, unless the brief says the store never discounts."),
  "home.offers.title": brief("The title above the products on sale.", "Two to four words. Under 40 characters. Never a percentage, a date or an end time."),
  "home.shelves.show": choice("Whether each of the first categories has a row of its products on the home page.", "On: it is what the page is made of."),
  "home.products.show": choice("Whether the first of all the store's products close the home page.", "On, unless the store has only a few products."),
  "home.products.title": brief("The title above those products.", "Two to five words. Under 40 characters."),

  "home.banner.show": choice("Whether a wide panel with a picture stands among the shelves.", "On when the brief has something worth saying once: how it chooses what it sells, a service, a season."),
  "home.banner.title": brief("The panel's words. With none it does not show.", "One idea. Under 50 characters, no full stop."),
  "home.banner.text": brief("One line under them.", "Under 120 characters. Only what the brief states."),
  "home.banner.button.label": brief("The words on the panel's button.", "Two or three words, an action."),
  "home.banner.button.to": { purpose: "Where the panel's button leads.", source: "merchant", style: "One of the store's own pages." },
  "home.banner.picture": { purpose: "The panel's picture. The words stand on its start side, over the main colour.", source: "brand", style: "One of the store's kinds of products in use at home, whole, on the far side of a wide picture, the near side plain. No text, no recognisable face." },

  "home.reasons.show": choice("Whether the reasons to buy here are on the home page.", "On when the brief gives at least two."),
  "home.reasons.items": brief("Two to four reasons to buy here, in one row.", "From what makes the business different in the brief. Never invent a guarantee, a delivery time or a number."),
  "home.reasons.items[].title": brief("One reason, named.", "Two to four words."),
  "home.reasons.items[].text": brief("That reason in one sentence.", "Under 90 characters, concrete."),

  "about.title": brief("The About page's title.", "Under 40 characters."),
  "about.text": brief("Who runs the store and how it chooses what it sells.", "Two or three short paragraphs in the brief's voice. Only facts the brief states."),
  "about.picture": { purpose: "The picture in an arch on the About page.", source: "brand", style: "Shelves or a counter with many different products of the kinds the store sells, orderly, in even light. No recognisable face, no text." },
  "about.values": brief("What the business stands for, as a short list.", "Up to four. Leave empty when the brief says nothing of it."),
  "about.values[].title": brief("One value, named.", "One to three words."),
  "about.values[].text": brief("What that value means in practice.", "One sentence, under 120 characters."),

  "contact.title": brief("The Contact page's title.", "A question or an invitation. Under 40 characters."),
  "contact.text": brief("A line above the ways to reach the business.", "Friendly, one or two sentences. Never promise a reply time the brief does not give."),
  "notFound.title": brief("The title of the page shown for an address the store has no page at.", "In the brand's voice, under 40 characters. May stay empty: a plain default is shown."),
  "notFound.text": brief("One line under that title, above the search and the way home.", "Kind and short. Never blame the visitor. May stay empty."),
};
