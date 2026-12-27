/**
 * The fill action's rules in the editor (sites/fill.md). Pure. Which settings a run writes is the
 * templates' own (`fillTargets`), and whether a run may start is the API's to answer.
 */
import { errorMessageKey } from "@orvistra/i18n";
import { z } from "zod";
import type { Language } from "@orvistra/templates";
import type { SiteFillCost, SiteFillError, SiteVideoError, StorePictureError } from "../../shared/site.service";
import type { Template } from "../../shared/template";

/** Mirrors the API's `FILL_NOTE_MAX` (core/sites/domain/site-fill-rules.ts), which still checks. */
export const FILL_NOTE_MAX = 1000;

export const fillSchema = z.object({
  note: z.string().trim().max(FILL_NOTE_MAX, { error: "site.fill.note.tooLong" }),
  pictures: z.boolean(),
  videos: z.boolean(),
  /** Photos of the product for the film, where the store shows no product with one. */
  videoPhotos: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
});
export type FillValues = z.infer<typeof fillSchema>;

/**
 * What the dialog offers about pictures: nothing when there is no place for one; for the whole
 * site, the places that are empty (the merchant's own pictures are kept); for one section, its
 * picture, made again when there is one.
 */
export interface PictureOffer {
  /** Chosen when the dialog opens: on where a place is empty. */
  on: boolean;
  /** A picture that is there now would be replaced. */
  replaces: boolean;
  /** A draft made again: the team's own pictures are drawn again, the person's are kept. */
  fresh?: boolean;
}
export function pictureOffer(
  slots: ReadonlyArray<{ path: string }>,
  has: (path: string) => boolean,
  group: string | null,
  fresh = false,
): PictureOffer | null {
  if (slots.length === 0) return null;
  if (fresh && group === null) return { on: true, replaces: true, fresh: true };
  const empty = slots.filter((slot) => !has(slot.path));
  if (group === null) return empty.length > 0 ? { on: true, replaces: false } : null;
  return { on: empty.length > 0, replaces: empty.length < slots.length };
}

/**
 * What the dialog offers about the films a template is drawn around (sites/fill.md, "The film"):
 * nothing when it has none, or (for the whole site) when every place has its video; else on where
 * one is empty. A video there now is never replaced by asking: a person puts the new one in its place.
 */
export function videoOffer(
  slots: ReadonlyArray<{ path: string }>,
  has: (path: string) => boolean,
  group: string | null,
  fresh = false,
): { on: boolean } | null {
  const empty = slots.some((slot) => !has(slot.path));
  return slots.length === 0 || (group === null && !fresh && !empty) ? null : { on: empty };
}

/** What a run may make, told before it is asked for (sites/fill.md, "Before it starts"). */
export interface FillAssets {
  /** How many of the site's texts and layout choices may be written. */
  texts: number;
  /** Where each picture and each film would go, in words. */
  pictures: string[];
  videos: string[];
}

/** A place in words: its section, then its own name. */
export function placeName(template: Pick<Template, "fields" | "groups">, path: string, locale: Language): string {
  const field = template.fields.find((each) => each.path === path);
  const group = template.groups.find((each) => each.key === field?.group);
  return [group?.label[locale], field?.label[locale]].filter(Boolean).join(locale === "ar" ? "، " : ", ");
}

/** The places a run would fill: for the whole site only the empty ones, for one section its own again. Mirrors what the API's run asks for (`SiteFills.run`). */
export function fillAssets(
  template: Pick<Template, "fields" | "groups">,
  targets: { texts: number; pictures: ReadonlyArray<{ path: string }>; videos: ReadonlyArray<{ path: string }> },
  has: (path: string) => boolean,
  group: string | null,
  locale: Language,
  fresh = false,
): FillAssets {
  const named = (slots: ReadonlyArray<{ path: string }>, all = group !== null) => slots.filter((slot) => all || !has(slot.path)).map((slot) => placeName(template, slot.path, locale));
  return { texts: targets.texts, pictures: named(targets.pictures), videos: named(targets.videos, group !== null || fresh) };
}

/** The most a run may take as its switches stand. Null: a part of it is not known now, and no total is said. */
export function fillTotal(
  cost: Pick<SiteFillCost, "texts" | "pictures" | "videos">,
  asks: { pictures: boolean; videos: boolean },
): number | null {
  const parts = [cost.texts, ...(asks.pictures ? [cost.pictures] : []), ...(asks.videos ? [cost.videos] : [])];
  return parts.reduce<number | null>((sum, part) => (sum === null || part === null ? null : sum + part), 0);
}

/** What a proposal would change, as a person reads it: each group of settings with the settings changed in it, in the template's order. */
export function proposedByGroup(
  template: Pick<Template, "fields" | "groups">,
  proposed: Readonly<Record<string, unknown>>,
  locale: Language,
): Array<{ group: string; settings: string[] }> {
  return template.groups.flatMap((group) => {
    const settings = template.fields
      .filter((field) => field.group === group.key && Object.hasOwn(proposed, field.path))
      .map((field) => field.label[locale]);
    return settings.length > 0 ? [{ group: group.label[locale], settings }] : [];
  });
}

/** Why a run ended with nothing written, in words. The keys every AI action answers have their text in the shared catalog. */
const OWN_ERRORS = {
  nothing_usable: "site.fill.error.nothing_usable",
  failed: "site.fill.error.failed",
  photo_missing: "site.fill.error.photo_missing",
} as const satisfies Partial<Record<SiteFillError | SiteVideoError, string>>;
type Own = keyof typeof OWN_ERRORS;
type Shared = Exclude<SiteFillError | StorePictureError | SiteVideoError, Own>;
const SHARED_ERRORS: readonly Shared[] = [
  "credits_exhausted",
  "plan_required",
  "ai_unavailable",
  "brief_incomplete",
  "workspace_locked",
  "site_out_of_date",
  "ai_media_closed",
  "ai_video_closed",
  "storage_full",
];

/** The text for why the Web designer wrote nothing, or why a picture or a film was not made. */
export const fillErrorKey = (error: SiteFillError | StorePictureError | SiteVideoError | null) =>
  error !== null && (SHARED_ERRORS as readonly string[]).includes(error)
    ? errorMessageKey(error)
    : Object.hasOwn(OWN_ERRORS, error ?? "")
      ? OWN_ERRORS[error as Own]
      : OWN_ERRORS.failed;
