/**
 * What the Designer is asked for a store's pictures (docs/features/sites/fill.md,
 * docs/features/sites/custom-pages.md): one picture for each numbered place, in the place's
 * shape. Pure: no database, no clock.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { lookNote, PRODUCT_NOT_SHOWN, type RoleId, taskSystemTurn } from "@/modules/core/team/team.module";

export const PICTURE_ARTIST: RoleId = "designer";
/** The actions' names in the ledger and the AI call records: the Designer writing what each picture shows, and each picture drawn. */
export const PICTURES_ACTION = "site.pictures";
export const PICTURE_ACTION = "site.picture";

/**
 * Why fewer pictures were made than asked for, as a key the dashboard turns into text:
 * `ai_media_closed` is the switch for pictures, `storage_full` a picture made that the account
 * had no room to keep in the store.
 */
export const PICTURE_ERRORS = ["credits_exhausted", "plan_required", "ai_unavailable", "ai_media_closed", "storage_full", "brief_incomplete", "workspace_locked", "site_out_of_date", "nothing_usable", "failed"] as const;
export type PictureError = (typeof PICTURE_ERRORS)[number];
export const pictureErrorOf = (code: string | null | undefined): PictureError => ((PICTURE_ERRORS as readonly string[]).includes(code ?? "") ? (code as PictureError) : "failed");

/** The longest side of a picture made for a store, in pixels, and the step a side is rounded to. */
const PICTURE_SIDE = 1024;
const PICTURE_STEP = 64;
/** The size a place's picture is made in: the place's shape, the longest side fixed. */
export function pictureSize([width, height]: readonly [number, number]): { width: number; height: number } {
  const short = (ratio: number) => Math.max(PICTURE_STEP, Math.round((PICTURE_SIDE * ratio) / PICTURE_STEP) * PICTURE_STEP);
  return width >= height ? { width: PICTURE_SIDE, height: short(height / width) } : { width: short(width / height), height: PICTURE_SIDE };
}
/** The size tried again when the image model refuses a shape. */
export const PICTURE_SQUARE = { width: PICTURE_SIDE, height: PICTURE_SIDE } as const;

/** A place for a picture: its name where it is asked from, its shape, and what a picture there is for. */
export interface PicturePlace {
  key: string;
  ratio: readonly [number, number];
  note: string;
}

/** The system turn of the Designer's part: the Designer as every task has it, and the brief. */
export const picturesSystemTurn = (brief: string): TextTurn => taskSystemTurn(PICTURE_ARTIST, brief);

/**
 * What the Designer is asked: one picture for each place, numbered. The places are listed in the
 * shape the Designer answers in (its one brief for pictures, PICTURE_NOTE), a place's number where
 * a post's goes, so its answer is read by the rule that reads every set of pictures.
 */
export function picturesRequest(input: { places: ReadonlyArray<Pick<PicturePlace, "note">>; note: string | null; look?: string | null }): TextTurn {
  const parts: string[] = [];
  // The look of the template these pictures will be shown in, in its own words.
  if (input.look) parts.push(lookNote(input.look));
  if (input.note) parts.push(`[What the person asked for]\n${input.note}`);
  // Drawn from no photo, so none shows a product: a store's products are seen in their own photos.
  parts.push(PRODUCT_NOT_SHOWN);
  parts.push(
    "[Task]\nPictures for the pages of the business's online store. Each numbered place below needs one picture: write one picture for each, with the place's number where a post's number goes, and the format given. The page writes its own text beside each.",
  );
  parts.push(`[Places]\n${input.places.map((place, index) => `### Picture: posts ${String(index + 1)} | wide\n${place.note}`).join("\n\n")}`);
  return { role: "user", content: parts.join("\n\n") };
}
