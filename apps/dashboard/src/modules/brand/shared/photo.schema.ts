/**
 * A photo's label and the product it shows, as the brand page and the Files page edit them
 * (brand-assets.md). Pure: no React. Mirrors the API's `UpdateFileDto`, which checks again.
 */
import { z } from "zod";
import type { PhotoBody, PhotoLabel, WorkspaceFile } from "./brand.service";

export const PHOTO_LABELS = ["product", "lifestyle", "team"] as const satisfies readonly PhotoLabel[];

/** A select's "nothing chosen": the select cannot hold an empty value. */
export const NONE = "none" as const;

export const photoSchema = z.object({ label: z.enum([NONE, ...PHOTO_LABELS]), productId: z.string() });
export type PhotoValues = z.infer<typeof photoSchema>;

/** A product that was removed since reads as none. */
export const photoValues = (photo: Pick<WorkspaceFile, "photoLabel" | "productId">, productIds: readonly string[]): PhotoValues => ({
  label: photo.photoLabel ?? NONE,
  productId: photo.productId && productIds.includes(photo.productId) ? photo.productId : NONE,
});

export const toPhotoBody = (values: PhotoValues): PhotoBody => ({
  label: values.label === NONE ? null : values.label,
  productId: values.productId === NONE ? null : values.productId,
});
