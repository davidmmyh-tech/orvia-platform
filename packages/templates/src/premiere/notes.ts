import type { SettingNote, VideoPlan } from "../kit/fields.ts";
import { siteNotes } from "../kit/site-content.ts";
import { themeNotes } from "../kit/theme-fields.ts";

/**
 * The film's three moments, the same for both screens so they tell one story. Written for the
 * Videographer, in words that hold for any product: a bag, a bottle, a lamp. What a moment is, how
 * the clips join them and that nothing is invented is told by the API with every such film
 * (`SCROLL_NOTE` in the API's `video-rules.ts`); only what is this template's is here.
 */
const MOMENTS = [
  "The opening: the product whole and at rest, facing the camera, alone on a dark surface with soft mist far behind it. Closed, switched off or empty, where the photos show it that way.",
  "The reveal: the most telling thing the photos show beyond the front, held still and clear: its parts apart, its inside, another side, or the detail that makes it special.",
  "The finish: the product whole again in the same place, at its best: switched on, filled or in warm light where a photo shows it so, else as in the opening with a brighter edge.",
];
const film = (shape: VideoPlan["shape"], note: string): VideoPlan => ({ shape, scroll: true, scenes: MOMENTS, note, still: "home.hero.picture" });

/** What the fill action is told about each of Premiere's settings: what it is for, where its value comes from, and how it should read. */
const sectionSwitch = (section: string): SettingNote => ({ purpose: `Whether the ${section} section is on the home page.`, source: "designer", style: "On when the brief gives enough to fill it well. Off rather than a section padded with general words." });

export const premiereNotes: Record<string, SettingNote> = {
  ...siteNotes,
  ...themeNotes,
  "theme.colors.background": {
    purpose: "The page's background. Left empty, Premiere draws a night background, a very dark shade of the main colour, which its film and stills fade into.",
    source: "designer",
    style: 'Keep null for the night background. Set a hex code such as "#F7F3EE" only when the brief asks for a light store.',
  },
  "theme.colors.text": {
    purpose: "The colour of text on the background. Left empty: light text on the night background.",
    source: "designer",
    style: "Keep null unless the background was set; then dark on a light one. It must be easy to read (contrast of at least 4.5 to 1).",
  },
  "header.showName": { purpose: "Whether the store's name is written beside its logo.", source: "designer", style: "On, unless the brief says the logo already spells the name." },
  "footer.note": { purpose: "One line at the foot of every page.", source: "brief", style: "A short promise or the place the business works from. Under 100 characters. May stay empty." },

  "home.hero.title": { purpose: "The first words a visitor reads, large, over the start of the film.", source: "brief", style: "What the one product is or does for the person, in the brief's voice. Under 32 characters, no full stop. Empty shows the product's name." },
  "home.hero.text": { purpose: "One sentence under the title, over the film.", source: "brief", style: "What makes this product worth having, under 110 characters. Only what the brief says of it." },
  "home.hero.picture": { purpose: "The product alone, filling the screen while there is no film.", source: "merchant", style: "A real photo of the product, chosen by the merchant; empty, the product's first photo. Never set it." },
  "home.film.video": {
    purpose: "The film that fills a wide screen and is played by the scroll.",
    source: "merchant",
    style: "Made by the Videographer from the product's photos and chosen by the merchant. Never set it.",
    video: film("wide", "Fills a computer's screen; some screens cut the frame's top and bottom. The product stands whole and centred, at most half the frame's height, a clear fifth above it (the store's top bar lies there) and below it, also lifted or close up. Words go over the left and right thirds: keep both plain."),
  },
  "home.film.phone": {
    purpose: "The same film for a phone held upright.",
    source: "merchant",
    style: "Made by the Videographer from the product's photos and chosen by the merchant. Never set it.",
    video: film("tall", "Fills a phone's screen, upright; some screens cut the frame's edges. The product stands whole, centred left to right with clear space at both sides, below a clear top sixth (the store's top bar lies there), also lifted or close up. Words go over the lower third: keep it dark, plain, empty."),
  },
  "home.film.beats": { purpose: "Two to four short things told over the film, one at a time, each beside the product as it moves.", source: "brief", style: "Three is best. The film shows the product at rest, then its most telling part, then whole again: say first what it is made of, then what is special in it, then what it does for the person. Only facts the brief states. Never invent a material, a size or a number." },
  "home.film.beats[].title": { purpose: "One thing, said large.", source: "brief", style: "Two to five words, under 30 characters, no full stop." },
  "home.film.beats[].text": { purpose: "That thing in one sentence.", source: "brief", style: "Under 90 characters, concrete." },

  "home.buy.title": { purpose: "The title over the product's price, choices and the button that buys it.", source: "brief", style: "An invitation, under 30 characters, no full stop." },

  "home.highlights.show": sectionSwitch("details"),
  "home.highlights.title": { purpose: "The title above the product's details.", source: "brief", style: "Under 30 characters." },
  "home.highlights.items": { purpose: "Two to six practical facts about the product: its size, how it is used, how it is cared for.", source: "brief", style: "Three is best, none of them already told over the film. Only facts the brief states. Never invent a material, a size, a guarantee or a number." },
  "home.highlights.items[].title": { purpose: "One fact, named.", source: "brief", style: "One to three words." },
  "home.highlights.items[].text": { purpose: "That fact in one sentence.", source: "brief", style: "Under 110 characters, concrete." },

  "home.story.show": sectionSwitch("making"),
  "home.story.title": { purpose: "The title of how the product is made.", source: "brief", style: "Under 40 characters." },
  "home.story.text": { purpose: "How and by whom the product is made, and why it is made that way.", source: "brief", style: "Three to five sentences in the brief's voice. Only facts the brief states." },
  "home.story.picture": { purpose: "A square picture beside that story.", source: "brand", style: "The making: the hands, the tools or the material, close. No recognisable face." },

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
