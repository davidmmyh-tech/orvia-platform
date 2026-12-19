/**
 * What the Files page edits on one file: its name and description, and for a photo its label and
 * product. Pure: no React. Mirrors the API's `UpdateFileDto` (`FILE_NAME_MAX`,
 * `FILE_DESCRIPTION_MAX` in the API's file-rules), which checks again.
 */
import { z } from "zod";
import type { FileBody, WorkspaceFile } from "../../shared/brand.service";
import { photoSchema, photoValues, toPhotoBody } from "../../shared/photo.schema";

export const FILE_CAPS = { name: 120, description: 500 } as const;

const tooLong = { error: "validation.tooLong" } as const;

/** The label and product are a photo's: on another file they keep their starting values and are not sent. */
export const fileDetailsSchema = photoSchema.extend({
  name: z.string().trim().max(FILE_CAPS.name, tooLong),
  description: z.string().trim().max(FILE_CAPS.description, tooLong),
});
export type FileDetailsValues = z.infer<typeof fileDetailsSchema>;

export const isPhoto = (file: Pick<WorkspaceFile, "kind">): boolean => file.kind === "photo";

export const fileDetailsValues = (file: WorkspaceFile, productIds: readonly string[]): FileDetailsValues => ({
  name: file.name ?? "",
  description: file.description ?? "",
  ...photoValues(file, productIds),
});

/** An empty field clears what was there. Only a photo sends a label and a product: the API refuses them on anything else. */
export const toFileDetailsBody = (values: FileDetailsValues, file: Pick<WorkspaceFile, "kind">): FileBody => ({
  name: values.name || null,
  description: values.description || null,
  ...(isPhoto(file) ? toPhotoBody(values) : {}),
});
