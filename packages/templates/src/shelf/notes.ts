import type { SettingNote } from "../kit/fields.ts";
import { siteNotes } from "../kit/site-content.ts";
import { themeNotes } from "../kit/theme-fields.ts";

/** What the fill action is told about each of Shelf's settings: what it is for, where its value comes from, and how it should read. */
export const shelfNotes: Record<string, SettingNote> = {
  ...siteNotes,
  ...themeNotes,
  "header.showName": { purpose: "Whether the store's name is written beside its logo.", source: "merchant", style: "Off when the logo already spells the name." },
  "footer.note": { purpose: "One line at the foot of every page.", source: "brief", style: "A short promise or the place the business works from. Under 100 characters. May stay empty." },

  "home.hero.title": { purpose: "The one line above the products on the home page.", source: "brief", style: "What the store sells, in the brief's voice. Under 45 characters, no full stop. The products are right below it: do not describe them one by one." },
  "home.hero.text": { purpose: "A sentence under that line.", source: "brief", style: "One sentence, under 140 characters: who it is for or what makes it different. No claim the brief does not make." },
  "home.hero.picture": { purpose: "A wide picture between the opening line and the products.", source: "brand", style: "A wide scene with the products in use and room around them, in the brand's colours and light. Never the logo." },

  "cards.size": { purpose: "How big each product is in a list: three in a row, or five.", source: "designer", style: "Large for few products or ones bought for their look. Small for many everyday ones." },

  "about.title": { purpose: "The About page's title.", source: "brief", style: "Under 40 characters." },
  "about.text": { purpose: "The story of the business.", source: "brief", style: "One or two short paragraphs in the brief's voice. Only facts the brief states." },
  "about.picture": { purpose: "A wide picture at the top of the About page.", source: "brand", style: "The workshop, the materials or the making of the product. No recognisable face." },
  "contact.title": { purpose: "The Contact page's title.", source: "brief", style: "Under 40 characters." },
  "contact.text": { purpose: "A line above the ways to reach the business.", source: "brief", style: "Friendly, one or two sentences. Never promise a reply time the brief does not give." },
};
