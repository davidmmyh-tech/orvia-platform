/**
 * The brief's form rules, one schema per section (workspace-brief.md). Mirrors the API's brief bodies.
 * Pure.
 */
import { z } from "zod";
import { requiredText } from "@/lib/form/fields";
import {
  CAPS,
  CATEGORIES,
  CHANNELS,
  DIALECTS,
  EMOJI,
  GOALS,
  LANGUAGES,
  REQUIRED_SECTIONS,
  SEASONS,
  SELLS_VIA,
  TONES,
} from "../../shared/brief-options";
import type {
  Brief,
  BriefCategory,
  BriefChannel,
  BriefCompletion,
  BriefDialect,
  BriefDraft,
  BriefEmoji,
  BriefGoal,
  BriefLanguage,
  BriefProduct,
  BriefProductBody,
  BriefSeason,
  BriefSellsVia,
  BriefTone,
  SectionBodies,
} from "../../shared/brief.service";

/**
 * The brief's forms: rules, starting values and what is sent. Pure: no React. The API checks the
 * same rules again. A choice not made yet is "", so every list starts on its placeholder.
 */
const required = { error: "validation.required" } as const;
const tooLong = { error: "validation.tooLong" } as const;

const oneOf = (list: readonly string[]) => z.string().refine((value) => list.includes(value), required);
const someOf = (list: readonly string[]) => z.array(z.string().refine((value) => list.includes(value)));
const optionalText = (max: number) => z.string().trim().max(max, tooLong);
const blankIsNull = (value: string) => value.trim() || null;

export const businessSchema = z.object({
  name: optionalText(CAPS.brandName),
  offer: requiredText(CAPS.offer),
  category: oneOf(CATEGORIES),
  sellsVia: someOf(SELLS_VIA).min(1, { error: "validation.pickOne" }),
  customersIn: requiredText(CAPS.customersIn),
  sendTo: optionalText(CAPS.sendTo),
});
export type BusinessValues = z.infer<typeof businessSchema>;

export const audienceSchema = z
  .object({
    who: requiredText(CAPS.who),
    why: requiredText(CAPS.why),
    language: oneOf(LANGUAGES),
    dialect: z.string(),
  })
  .refine((values) => !writesArabic(values.language) || DIALECTS.includes(values.dialect as BriefDialect), {
    path: ["dialect"],
    ...required,
  });
export type AudienceValues = z.infer<typeof audienceSchema>;

/** Arabic content names its dialect. */
export const writesArabic = (language: string) => language === "ar" || language === "both";

export const voiceSchema = z.object({
  tones: someOf(TONES)
    .min(CAPS.tonesMin, { error: "brief.voice.tones.error" })
    .max(CAPS.tonesMax, { error: "brief.voice.tones.error" }),
  wordsToUse: z.array(z.string()).max(CAPS.words),
  wordsToAvoid: z.array(z.string()).max(CAPS.words),
  emoji: oneOf(EMOJI),
  sample: optionalText(CAPS.sample),
});
export type VoiceValues = z.infer<typeof voiceSchema>;

export const goalsSchema = z.object({
  mainGoal: oneOf(GOALS),
  seasons: someOf(SEASONS),
  ownDates: optionalText(CAPS.ownDates),
});
export type GoalsValues = z.infer<typeof goalsSchema>;

export const channelSchema = z.object({
  channel: oneOf(CHANNELS),
  handle: requiredText(CAPS.handle),
});
export type ChannelValues = z.infer<typeof channelSchema>;
export const channelsSchema = z.object({ items: z.array(channelSchema).max(CAPS.channels) });
export type ChannelsValues = z.infer<typeof channelsSchema>;

export const rulesSchema = z.object({
  neverSay: z.array(z.string()).max(CAPS.neverSayItems),
  competitors: optionalText(CAPS.competitors),
  difference: optionalText(CAPS.difference),
});
export type RulesValues = z.infer<typeof rulesSchema>;

/** A web address a person can open: http or https. */
export const isLink = (value: string) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

export const productSchema = z.object({
  name: requiredText(CAPS.productName),
  description: requiredText(CAPS.productText),
  difference: requiredText(CAPS.productText),
  priceRange: optionalText(CAPS.priceRange),
  link: optionalText(CAPS.link).refine((value) => !value || isLink(value), { error: "brief.product.link.error" }),
  isKey: z.boolean(),
});
export type ProductValues = z.infer<typeof productSchema>;

export const shortcutSchema = z.object({
  text: z
    .string()
    .trim()
    .min(CAPS.draftMin, { error: "brief.shortcut.tooShort" })
    .max(CAPS.draftMax, tooLong),
});
export type ShortcutValues = z.infer<typeof shortcutSchema>;

/** The sections a form saves whole, with their form values. */
export type SectionValues = {
  business: BusinessValues;
  audience: AudienceValues;
  voice: VoiceValues;
  goals: GoalsValues;
  channels: ChannelsValues;
  rules: RulesValues;
};

/**
 * A section's starting values: what is saved, with the draft's fields over it when there is one
 * (a draft fills only what it could read).
 */
export function businessValues(saved: Brief["business"], brandName: string, draft?: BriefDraft["business"]): BusinessValues {
  const from = { ...saved, ...draft };
  return {
    // The name in use now (the API's `brandName`: the saved one, else the workspace's), unless the draft read one.
    name: draft?.name ?? brandName,
    offer: from.offer ?? "",
    category: from.category ?? "",
    sellsVia: from.sellsVia ?? [],
    customersIn: from.customersIn ?? "",
    sendTo: from.sendTo ?? "",
  };
}

export function audienceValues(saved: Brief["audience"], draft?: BriefDraft["audience"]): AudienceValues {
  const from = { ...saved, ...draft };
  return { who: from.who ?? "", why: from.why ?? "", language: from.language ?? "", dialect: from.dialect ?? "" };
}

export function voiceValues(saved: Brief["voice"], draft?: BriefDraft["voice"]): VoiceValues {
  const from = { ...saved, ...draft };
  return {
    tones: from.tones ?? [],
    wordsToUse: from.wordsToUse ?? [],
    wordsToAvoid: from.wordsToAvoid ?? [],
    emoji: from.emoji ?? "",
    sample: from.sample ?? "",
  };
}

export function goalsValues(saved: Brief["goals"], draft?: BriefDraft["goals"]): GoalsValues {
  const from = { ...saved, ...draft };
  return { mainGoal: from.mainGoal ?? "", seasons: from.seasons ?? [], ownDates: from.ownDates ?? "" };
}

export function channelsValues(saved: Brief["channels"]): ChannelsValues {
  return { items: saved?.items ?? [] };
}

export function rulesValues(saved: Brief["rules"], draft?: BriefDraft["rules"]): RulesValues {
  const from = { ...saved, ...draft };
  return { neverSay: from.neverSay ?? [], competitors: from.competitors ?? "", difference: from.difference ?? "" };
}

export function productValues(from?: Partial<BriefProduct> | null): ProductValues {
  return {
    name: from?.name ?? "",
    description: from?.description ?? "",
    difference: from?.difference ?? "",
    priceRange: from?.priceRange ?? "",
    link: from?.link ?? "",
    isKey: from?.isKey ?? false,
  };
}

/** What each form sends. The values passed their schema, so each choice is one of its list. */
export const toBody = {
  business: (values: BusinessValues): SectionBodies["business"] => ({
    name: blankIsNull(values.name),
    offer: values.offer,
    category: values.category as BriefCategory,
    sellsVia: values.sellsVia as BriefSellsVia[],
    customersIn: values.customersIn,
    sendTo: blankIsNull(values.sendTo),
  }),
  audience: (values: AudienceValues): SectionBodies["audience"] => ({
    who: values.who,
    why: values.why,
    language: values.language as BriefLanguage,
    // English content has no dialect, whatever was chosen before the language changed.
    dialect: writesArabic(values.language) ? (values.dialect as BriefDialect) : null,
  }),
  voice: (values: VoiceValues): SectionBodies["voice"] => ({
    tones: values.tones as BriefTone[],
    wordsToUse: values.wordsToUse,
    wordsToAvoid: values.wordsToAvoid,
    emoji: values.emoji as BriefEmoji,
    sample: blankIsNull(values.sample),
  }),
  goals: (values: GoalsValues): SectionBodies["goals"] => ({
    mainGoal: values.mainGoal as BriefGoal,
    seasons: values.seasons as BriefSeason[],
    ownDates: blankIsNull(values.ownDates),
  }),
  channels: (values: ChannelsValues): SectionBodies["channels"] => ({
    items: values.items.map((item) => ({ channel: item.channel as BriefChannel, handle: item.handle })),
  }),
  rules: (values: RulesValues): SectionBodies["rules"] => ({
    neverSay: values.neverSay,
    competitors: blankIsNull(values.competitors),
    difference: blankIsNull(values.difference),
  }),
} satisfies { [S in keyof SectionValues]: (values: SectionValues[S]) => SectionBodies[S] };

export const toProductBody = (values: ProductValues): BriefProductBody => ({
  name: values.name,
  description: values.description,
  difference: values.difference,
  priceRange: blankIsNull(values.priceRange),
  link: blankIsNull(values.link),
  isKey: values.isKey,
});

/** How many of the required sections are done, for the progress line. */
export function requiredDone(done: BriefCompletion): { done: number; of: number } {
  return { done: REQUIRED_SECTIONS.filter((section) => done[section]).length, of: REQUIRED_SECTIONS.length };
}

/** Adds a word to a list: trimmed, not twice (whatever the case), within the list's size. */
export function addWord(list: string[], word: string, max: number): string[] {
  const cleaned = word.trim().replace(/\s+/g, " ");
  if (!cleaned || list.length >= max) return list;
  if (list.some((item) => item.toLowerCase() === cleaned.toLowerCase())) return list;
  return [...list, cleaned];
}

/** The channels still free to add: each once, except "other". `keep` is the one being edited. */
export function freeChannels(items: ChannelValues[], keep?: string): BriefChannel[] {
  return CHANNELS.filter(
    (channel) => channel === "other" || channel === keep || !items.some((item) => item.channel === channel),
  );
}
