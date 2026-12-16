/**
 * The form rules of the note sent with "ask for changes". Mirrors the API's AskChangesDto
 * (CHANGE_NOTE_MAX in task-rules.ts), which checks again.
 */
import { z } from "zod";

export const CHANGE_NOTE_MAX = 1000;

export const changeNoteSchema = z.object({
  note: z.string().trim().min(1, { error: "validation.required" }).max(CHANGE_NOTE_MAX, { error: "validation.tooLong" }),
});

export type ChangeNoteValues = z.infer<typeof changeNoteSchema>;

/** The note sent with "try another preview" of a 3D model: it may be empty. Mirrors the API's PreviewAgainDto. */
export const previewNoteSchema = z.object({ note: z.string().trim().max(CHANGE_NOTE_MAX, { error: "validation.tooLong" }) });
