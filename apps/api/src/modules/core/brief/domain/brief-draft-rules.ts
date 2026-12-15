import {
  BRIEF_CAPS,
  BRIEF_CATEGORIES,
  BRIEF_DIALECTS,
  BRIEF_EMOJI,
  BRIEF_GOALS,
  BRIEF_LANGUAGES,
  BRIEF_SEASONS,
  BRIEF_SELLS_VIA,
  BRIEF_TONES,
  type BriefAudience,
  type BriefBusiness,
  type BriefGoals,
  type BriefProductFacts,
  type BriefRules,
  type BriefVoice,
  clean,
  cleanList,
} from "./brief-rules";

/**
 * The shortcut "Tell us about your business" (docs/features/workspace-brief.md): what the model
 * is asked, and how its answer becomes a draft. Pure. The answer is never trusted: only fields
 * that fit the brief's lists and caps are kept, and nothing is saved from here.
 */

export const DRAFT_TEXT_MIN = 20;
export const DRAFT_TEXT_MAX = 1_500;
export const DRAFT_PRODUCTS = 5;
/** The most a draft writes. */
export const DRAFT_MAX_TOKENS = 1_200;

const oneOf = (values: readonly string[]) => values.map((value) => `"${value}"`).join(" | ");

/** The system turn: the same every time, so it can be cached. */
export const DRAFT_SYSTEM = [
  "You fill in a marketing brief from a business owner's own description of their business.",
  "Answer with one JSON object and nothing else. Use only what the description says: never invent a price, a claim, a name or a fact. Leave out any field you cannot fill from the description.",
  "Write each text in the language the description is written in. Keep every text short.",
  "The JSON object has these optional fields:",
  `"business": { "name": the brand's name, only if they say it, "offer": what they sell in one line, "category": ${oneOf(BRIEF_CATEGORIES)}, "sellsVia": array of ${oneOf(BRIEF_SELLS_VIA)}, "customersIn": where their customers are, "sendTo": the link or place where people buy, only if they give it }`,
  `"products": array of up to ${DRAFT_PRODUCTS} { "name", "description", "difference": what makes it different, "priceRange": only if stated }`,
  `"audience": { "who": who buys, "why": why they buy, "language": ${oneOf(BRIEF_LANGUAGES)} (the language of their content), "dialect": ${oneOf(BRIEF_DIALECTS)} (only for Arabic content) }`,
  `"voice": { "tones": 2 or 3 of ${oneOf(BRIEF_TONES)}, "wordsToUse": array, "wordsToAvoid": array, "emoji": ${oneOf(BRIEF_EMOJI)} }`,
  `"goals": { "mainGoal": ${oneOf(BRIEF_GOALS)}, "seasons": array of ${oneOf(BRIEF_SEASONS)} }`,
  `"rules": { "neverSay": array of things never to say, "competitors", "difference": what this business does differently }`,
].join("\n");

export interface BriefDraft {
  business: Partial<BriefBusiness> | null;
  products: Array<Partial<BriefProductFacts> & { name: string }>;
  audience: Partial<BriefAudience> | null;
  voice: Partial<BriefVoice> | null;
  goals: Partial<BriefGoals> | null;
  rules: Partial<BriefRules> | null;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** The first JSON object in the answer: models wrap it in words or a code block. */
export function firstJsonObject(text: string): Json | null {
  for (let start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i += 1) {
      const char = text[i];
      if (inString) {
        if (char === "\\") i += 1;
        else if (char === '"') inString = false;
      } else if (char === '"') inString = true;
      else if (char === "{") depth += 1;
      else if (char === "}" && (depth -= 1) === 0) {
        try {
          const parsed: unknown = JSON.parse(text.slice(start, i + 1));
          if (isObject(parsed)) return parsed;
        } catch {
          // Not JSON from this brace: try the next one.
        }
        break;
      }
    }
  }
  return null;
}

/** A text within its cap: cut at the cap, never refused (it is a draft the person checks). */
const text = (value: unknown, cap: number): string | undefined => {
  const cleaned = typeof value === "string" ? clean(value) : null;
  return cleaned ? cleaned.slice(0, cap).trim() : undefined;
};
const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined => (allowed.includes(value as T) ? (value as T) : undefined);
const pickMany = <T extends string>(value: unknown, allowed: readonly T[]): T[] => (Array.isArray(value) ? [...new Set(value.filter((item): item is T => allowed.includes(item as T)))] : []);
const texts = (value: unknown, cap: number, most: number): string[] =>
  Array.isArray(value) ? cleanList(value.filter((item): item is string => typeof item === "string")).map((item) => item.slice(0, cap).trim()).slice(0, most) : [];

/** Only the keys that have a value; null when none has. */
function filled<T extends object>(section: T): Partial<T> | null {
  const entries = Object.entries(section).filter(([, value]) => value !== undefined && !(Array.isArray(value) && value.length === 0));
  return entries.length > 0 ? (Object.fromEntries(entries) as Partial<T>) : null;
}

/** What the model's answer gives, within the brief's lists and caps. Null: no JSON object in it. */
export function draftFrom(answer: string): BriefDraft | null {
  const json = firstJsonObject(answer);
  if (!json) return null;
  const section = (key: string): Json => (isObject(json[key]) ? json[key] : {});
  const business = section("business");
  const audience = section("audience");
  const voice = section("voice");
  const goals = section("goals");
  const rules = section("rules");

  const language = pick(audience.language, BRIEF_LANGUAGES);
  const tones = pickMany(voice.tones, BRIEF_TONES).slice(0, BRIEF_CAPS.tonesMax);
  const products = (Array.isArray(json.products) ? json.products : [])
    .filter(isObject)
    .map((product) => ({
      name: text(product.name, BRIEF_CAPS.productName),
      description: text(product.description, BRIEF_CAPS.productText),
      difference: text(product.difference, BRIEF_CAPS.productText),
      priceRange: text(product.priceRange, BRIEF_CAPS.priceRange),
    }))
    .filter((product): product is typeof product & { name: string } => product.name !== undefined)
    .map((product) => filled(product) as Partial<BriefProductFacts> & { name: string })
    .slice(0, DRAFT_PRODUCTS);

  return {
    business: filled({
      name: text(business.name, BRIEF_CAPS.brandName),
      offer: text(business.offer, BRIEF_CAPS.offer),
      category: pick(business.category, BRIEF_CATEGORIES),
      sellsVia: pickMany(business.sellsVia, BRIEF_SELLS_VIA),
      customersIn: text(business.customersIn, BRIEF_CAPS.customersIn),
      sendTo: text(business.sendTo, BRIEF_CAPS.sendTo),
    }),
    products,
    audience: filled({
      who: text(audience.who, BRIEF_CAPS.who),
      why: text(audience.why, BRIEF_CAPS.why),
      language,
      // A dialect only goes with Arabic content.
      dialect: language && language !== "en" ? pick(audience.dialect, BRIEF_DIALECTS) : undefined,
    }),
    voice: filled({
      tones,
      wordsToUse: texts(voice.wordsToUse, BRIEF_CAPS.word, BRIEF_CAPS.words),
      wordsToAvoid: texts(voice.wordsToAvoid, BRIEF_CAPS.word, BRIEF_CAPS.words),
      emoji: pick(voice.emoji, BRIEF_EMOJI),
    }),
    goals: filled({ mainGoal: pick(goals.mainGoal, BRIEF_GOALS), seasons: pickMany(goals.seasons, BRIEF_SEASONS) }),
    rules: filled({
      neverSay: texts(rules.neverSay, BRIEF_CAPS.neverSay, BRIEF_CAPS.neverSayItems),
      competitors: text(rules.competitors, BRIEF_CAPS.competitors),
      difference: text(rules.difference, BRIEF_CAPS.difference),
    }),
  };
}

/** Whether the draft found anything at all. */
export const draftIsEmpty = (draft: BriefDraft): boolean =>
  draft.products.length === 0 && [draft.business, draft.audience, draft.voice, draft.goals, draft.rules].every((section) => section === null);
