/** Asking the Web designer for a page (sites/custom-pages.md). Pure. */
import { errorMessageKey } from "@orvistra/i18n";
import { z } from "zod";
import type { PageKind } from "@/modules/team";
import type { PageRunError } from "../../shared/pages.service";
import type { StorePictureError } from "../../shared/site.service";

/** Mirrors the API's `PAGE_NOTE_MAX` (core/pages/domain/page-run-rules.ts), which still checks. */
export const PAGE_NOTE_MAX = 1000;
export const askDesignerSchema = z.object({
  note: z.string().trim().max(PAGE_NOTE_MAX, { error: "pages.designer.note.tooLong" }),
  /** What kind of page it is, by the API's own list; null leaves it to the Web designer, or as it is. */
  kind: z.custom<PageKind>().nullable(),
  pictures: z.boolean(),
});
export type AskDesignerValues = z.infer<typeof askDesignerSchema>;

/** Why a run wrote nothing, in words. The keys every AI action answers have their text in the shared catalog. */
export const runErrorKey = (error: PageRunError | null) =>
  error === "nothing_usable"
    ? ("pages.designer.error.nothing_usable" as const)
    : error === null || error === "failed"
      ? ("pages.designer.error.failed" as const)
      : errorMessageKey(error);

/** Why the page has fewer pictures than were asked for, in words. */
export const pictureErrorKey = (error: StorePictureError) =>
  error === "nothing_usable" || error === "failed"
    ? ("pages.designer.pictures.failed" as const)
    : errorMessageKey(error);
