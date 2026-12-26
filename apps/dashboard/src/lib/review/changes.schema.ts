/**
 * The person's words sent back with a draft (ai-and-chat.md, Reviewing in the chat). The bound
 * mirrors the API's, the same for every kind of draft (`CHANGE_NOTE_MAX`, `FILL_NOTE_MAX`,
 * `PAGE_NOTE_MAX`, `DRAFT_NOTE_MAX` and a plan's note), which still checks. Pure.
 */
import { z } from "zod";

export const CHANGES_NOTE_MAX = 1000;
export const changesSchema = z.object({
  note: z.string().trim().min(1, { error: "validation.required" }).max(CHANGES_NOTE_MAX, { error: "validation.tooLong" }),
});
export type ChangesValues = z.infer<typeof changesSchema>;
