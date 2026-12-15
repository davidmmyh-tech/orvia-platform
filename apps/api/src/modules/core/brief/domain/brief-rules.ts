/**
 * The workspace brief's rules (docs/features/workspace-brief.md). Pure: no database, no HTTP.
 * Every field has a cap, because the brief goes first in every agent call and costs credits each time.
 */

export const BRIEF_CATEGORIES = ["fashion", "beauty", "food_drink", "home_decor", "electronics", "health_fitness", "education", "services", "real_estate", "travel", "kids", "handmade", "other"] as const;
export const BRIEF_SELLS_VIA = ["online_store", "social_pages", "physical_shop", "marketplaces"] as const;
export const BRIEF_LANGUAGES = ["en", "ar", "both"] as const;
export const BRIEF_DIALECTS = ["egyptian", "gulf", "levantine", "msa"] as const;
export const BRIEF_TONES = ["warm", "playful", "premium", "direct", "expert", "calm", "bold", "friendly"] as const;
export const BRIEF_EMOJI = ["none", "few", "freely"] as const;
export const BRIEF_GOALS = ["sales", "awareness", "launch", "leads", "returning_customers"] as const;
export const BRIEF_SEASONS = ["ramadan", "eid", "valentines", "black_friday", "white_friday", "back_to_school"] as const;
export const BRIEF_CHANNELS = ["instagram", "facebook", "tiktok", "linkedin", "website", "whatsapp_business", "other"] as const;

export type BriefCategory = (typeof BRIEF_CATEGORIES)[number];
export type BriefSellsVia = (typeof BRIEF_SELLS_VIA)[number];
export type BriefLanguage = (typeof BRIEF_LANGUAGES)[number];
export type BriefDialect = (typeof BRIEF_DIALECTS)[number];
export type BriefTone = (typeof BRIEF_TONES)[number];
export type BriefEmoji = (typeof BRIEF_EMOJI)[number];
export type BriefGoal = (typeof BRIEF_GOALS)[number];
export type BriefSeason = (typeof BRIEF_SEASONS)[number];
export type BriefChannel = (typeof BRIEF_CHANNELS)[number];

/** The most characters (or items) each field holds. */
export const BRIEF_CAPS = {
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
} as const;

export interface BriefBusiness {
  /** The brand's name as the team should say it. Null (or absent, in a brief saved before it existed): the workspace's name. */
  name?: string | null;
  offer: string;
  category: BriefCategory;
  sellsVia: BriefSellsVia[];
  customersIn: string;
  /** Where a campaign sends people to buy: a link, an address, a marketplace page. Asked once here, so the team does not ask in every campaign. */
  sendTo?: string | null;
}
export interface BriefAudience {
  who: string;
  why: string;
  language: BriefLanguage;
  /** Set when the content is in Arabic (`ar` or `both`). */
  dialect: BriefDialect | null;
}
export interface BriefVoice {
  tones: BriefTone[];
  wordsToUse: string[];
  wordsToAvoid: string[];
  emoji: BriefEmoji;
  sample: string | null;
}
export interface BriefGoals {
  mainGoal: BriefGoal;
  seasons: BriefSeason[];
  ownDates: string | null;
}
export interface BriefChannelLink {
  channel: BriefChannel;
  handle: string;
}
export interface BriefChannels {
  items: BriefChannelLink[];
}
export interface BriefRules {
  neverSay: string[];
  competitors: string | null;
  difference: string | null;
}
export interface BriefProductFacts {
  name: string;
  description: string;
  difference: string;
  priceRange: string | null;
  link: string | null;
  isKey: boolean;
}

export interface BriefSections {
  business: BriefBusiness | null;
  audience: BriefAudience | null;
  voice: BriefVoice | null;
  goals: BriefGoals | null;
  channels: BriefChannels | null;
  rules: BriefRules | null;
}

/** The brand's name: the one given in the brief, else the workspace's name. The one place this default is decided. */
export const brandNameOf = (business: BriefBusiness | null, workspaceName: string): string => business?.name || workspaceName;

export const BRIEF_SECTIONS = ["business", "products", "audience", "voice", "goals", "channels", "rules"] as const;
export type BriefSection = (typeof BRIEF_SECTIONS)[number];
/** Until these are done, agents cannot be given work (`brief_incomplete`). */
export const REQUIRED_SECTIONS = ["business", "products", "audience", "voice"] as const satisfies readonly BriefSection[];

/** Which sections are done. Products: at least one. */
export function completion(sections: BriefSections, productCount: number): Record<BriefSection, boolean> {
  return {
    business: sections.business !== null,
    products: productCount > 0,
    audience: sections.audience !== null,
    voice: sections.voice !== null,
    goals: sections.goals !== null,
    channels: sections.channels !== null && sections.channels.items.length > 0,
    rules: sections.rules !== null,
  };
}

export const isReady = (done: Record<BriefSection, boolean>): boolean => REQUIRED_SECTIONS.every((section) => done[section]);

export interface FieldProblem {
  field: string;
  rule: string;
}

/** Arabic content names its dialect; English-only content has none. */
export function audienceProblems(audience: Pick<BriefAudience, "language" | "dialect">): FieldProblem[] {
  const arabic = audience.language !== "en";
  if (arabic && !audience.dialect) return [{ field: "dialect", rule: "needed_for_arabic" }];
  if (!arabic && audience.dialect) return [{ field: "dialect", rule: "only_for_arabic" }];
  return [];
}

/** Trimmed, with inner runs of spaces as one; null when nothing is left. */
export const clean = (text: string | null | undefined): string | null => {
  const value = (text ?? "").replace(/\s+/g, " ").trim();
  return value === "" ? null : value;
};

/** Trimmed, empty ones dropped, each once (whatever the case), in the order given. */
export function cleanList(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const value = clean(item);
    if (!value || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push(value);
  }
  return out;
}

/** A link people can open: http or https. */
export function isLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
