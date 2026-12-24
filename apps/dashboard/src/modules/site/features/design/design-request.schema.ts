/**
 * The design request form and the changes form (sites/custom-designs.md). Their bounds mirror the
 * API's `design-rules.ts` (references, notes, links), which checks them again. Pure.
 */
import { z } from "zod";
import type {
  DesignChanges,
  DesignPage,
  DesignReferenceInput,
  NewDesignRequest,
} from "../../shared/designs.service";

export const DESIGN_PAGES = [
  "home",
  "products",
  "product",
  "about",
  "contact",
  "cart",
] as const satisfies readonly DesignPage[];
export const MAX_REFERENCES = 10;
export const REFERENCE_NOTE_MAX = 500;
export const REFERENCE_URL_MAX = 2000;
export const NOTES_MAX = 2000;
export const CHANGES_MAX = 2000;
/** A reference picture: the API's upload bounds. */
export const PICTURE_MAX_BYTES = 10 * 1024 * 1024;
export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** An http or https address, as the API takes it; empty is none. */
export const isReferenceUrl = (value: string): boolean => {
  const text = value.trim();
  if (!text) return true;
  try {
    const url = new URL(text);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

export const referenceSchema = z
  .object({
    url: z
      .string()
      .trim()
      .max(REFERENCE_URL_MAX, { error: "validation.tooLong" })
      .refine(isReferenceUrl, { error: "design.form.url.invalid" }),
    note: z
      .string()
      .trim()
      .min(1, { error: "validation.required" })
      .max(REFERENCE_NOTE_MAX, { error: "validation.tooLong" }),
    picture: z.instanceof(File).nullable(),
  })
  .refine((ref) => ref.url !== "" || ref.picture !== null, {
    path: ["url"],
    error: "design.form.linkOrPicture",
  });
export type ReferenceValues = z.infer<typeof referenceSchema>;
export const emptyReference = (): ReferenceValues => ({ url: "", note: "", picture: null });

export const designRequestSchema = z.object({
  pages: z.array(z.enum(DESIGN_PAGES)),
  notes: z.string().trim().max(NOTES_MAX, { error: "validation.tooLong" }),
  references: z
    .array(referenceSchema)
    .min(1, { error: "design.form.references.none" })
    .max(MAX_REFERENCES, { error: "design.form.references.many" }),
});
export type DesignRequestValues = z.infer<typeof designRequestSchema>;
export const emptyDesignRequest = (): DesignRequestValues => ({
  pages: [],
  notes: "",
  references: [],
});

export const designChangesSchema = z.object({
  changes: z
    .string()
    .trim()
    .min(1, { error: "validation.required" })
    .max(CHANGES_MAX, { error: "validation.tooLong" }),
  references: z
    .array(referenceSchema)
    .max(MAX_REFERENCES, { error: "design.form.references.many" }),
});
export type DesignChangesValues = z.infer<typeof designChangesSchema>;

/** The references as the API takes them, each picture already uploaded (`pictureIds` in the same order, null for none). */
export const toReferences = (
  references: ReferenceValues[],
  pictureIds: (string | null)[],
): DesignReferenceInput[] =>
  references.map((ref, i) => ({
    ...(ref.url.trim() ? { url: ref.url.trim() } : {}),
    ...(pictureIds[i] ? { pictureId: pictureIds[i]! } : {}),
    note: ref.note.trim(),
  }));

export const toDesignRequest = (
  values: DesignRequestValues,
  pictureIds: (string | null)[],
): NewDesignRequest => ({
  pages: values.pages,
  notes: values.notes.trim(),
  references: toReferences(values.references, pictureIds),
});

export const toDesignChanges = (
  values: DesignChangesValues,
  pictureIds: (string | null)[],
): DesignChanges => ({
  changes: values.changes.trim(),
  references: toReferences(values.references, pictureIds),
});
