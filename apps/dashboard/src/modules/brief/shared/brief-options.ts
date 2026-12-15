/**
 * The choices the brief offers (categories, tones, goals, channels and the rest), its sections, and
 * its caps, in the order the page shows them.
 */
import type {
  BriefCategory,
  BriefChannel,
  BriefDialect,
  BriefEmoji,
  BriefGoal,
  BriefLanguage,
  BriefSeason,
  BriefSection,
  BriefSellsVia,
  BriefTone,
} from "./brief.service";

/**
 * The brief's fixed lists and caps, the same as the API's (it checks them again). Pure. A value
 * the API adds and this file misses fails the type check below.
 */
type Covers<All extends string, List extends readonly All[]> =
  Exclude<All, List[number]> extends never ? List : never;
const all =
  <All extends string>() =>
  <const List extends readonly All[]>(list: Covers<All, List>) =>
    list;

export const CATEGORIES = all<BriefCategory>()([
  "fashion",
  "beauty",
  "food_drink",
  "home_decor",
  "electronics",
  "health_fitness",
  "education",
  "services",
  "real_estate",
  "travel",
  "kids",
  "handmade",
  "other",
]);
export const SELLS_VIA = all<BriefSellsVia>()([
  "online_store",
  "social_pages",
  "physical_shop",
  "marketplaces",
]);
export const LANGUAGES = all<BriefLanguage>()(["en", "ar", "both"]);
export const DIALECTS = all<BriefDialect>()(["egyptian", "gulf", "levantine", "msa"]);
export const TONES = all<BriefTone>()([
  "warm",
  "playful",
  "premium",
  "direct",
  "expert",
  "calm",
  "bold",
  "friendly",
]);
export const EMOJI = all<BriefEmoji>()(["none", "few", "freely"]);
export const GOALS = all<BriefGoal>()([
  "sales",
  "awareness",
  "launch",
  "leads",
  "returning_customers",
]);
export const SEASONS = all<BriefSeason>()([
  "ramadan",
  "eid",
  "valentines",
  "black_friday",
  "white_friday",
  "back_to_school",
]);
export const CHANNELS = all<BriefChannel>()([
  "instagram",
  "facebook",
  "tiktok",
  "linkedin",
  "website",
  "whatsapp_business",
  "other",
]);

/** In the order the page shows them. */
export const SECTIONS = all<BriefSection>()([
  "business",
  "products",
  "audience",
  "voice",
  "goals",
  "channels",
  "rules",
]);
/** Your team cannot be given work until these are done. */
export const REQUIRED_SECTIONS: readonly BriefSection[] = ["business", "products", "audience", "voice"];

export const CAPS = {
  brandName: 80,
  offer: 200,
  customersIn: 120,
  sendTo: 200,
  who: 200,
  why: 300,
  word: 30,
  words: 10,
  sample: 400,
  ownDates: 200,
  handle: 120,
  channels: 10,
  neverSay: 120,
  neverSayItems: 10,
  competitors: 200,
  difference: 300,
  productName: 80,
  productText: 160,
  priceRange: 60,
  link: 300,
  products: 50,
  tonesMin: 2,
  tonesMax: 3,
  draftMin: 20,
  draftMax: 1500,
} as const;
