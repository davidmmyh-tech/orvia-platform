/**
 * The fill action's rules in the editor (sites/fill.md). Pure. Which settings a run writes is the
 * templates' own (`fillTargets`), and whether a run may start is the API's to answer.
 */
import { errorMessageKey } from "@orvistra/i18n";
import { z } from "zod";
import type { Language } from "@orvistra/templates";
import type { SiteFillError, StorePictureError } from "../../shared/site.service";
import type { Template } from "../../shared/template";

/** Mirrors the API's `FILL_NOTE_MAX` (core/sites/domain/site-fill-rules.ts), which still checks. */
export const FILL_NOTE_MAX = 1000;

export const fillSchema = z.object({
  note: z.string().trim().max(FILL_NOTE_MAX, { error: "site.fill.note.tooLong" }),
  pictures: z.boolean(),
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
}
export function pictureOffer(
  slots: ReadonlyArray<{ path: string }>,
  has: (path: string) => boolean,
  group: string | null,
): PictureOffer | null {
  if (slots.length === 0) return null;
  const empty = slots.filter((slot) => !has(slot.path));
  if (group === null) return empty.length > 0 ? { on: true, replaces: false } : null;
  return { on: empty.length > 0, replaces: empty.length < slots.length };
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
} as const satisfies Partial<Record<SiteFillError, string>>;
type Own = keyof typeof OWN_ERRORS;
type Shared = Exclude<SiteFillError | StorePictureError, Own>;
const SHARED_ERRORS: readonly Shared[] = [
  "credits_exhausted",
  "plan_required",
  "ai_unavailable",
  "brief_incomplete",
  "workspace_locked",
  "site_out_of_date",
  "ai_media_closed",
  "storage_full",
];

/** The text for why the Web designer wrote nothing, or why a picture was not made. */
export const fillErrorKey = (error: SiteFillError | StorePictureError | null) =>
  error !== null && (SHARED_ERRORS as readonly string[]).includes(error)
    ? errorMessageKey(error)
    : Object.hasOwn(OWN_ERRORS, error ?? "")
      ? OWN_ERRORS[error as Own]
      : OWN_ERRORS.failed;
