/**
 * The review form of one feedback item: the status staff set and their internal note
 * (output-feedback.md). Pure.
 */
import { z } from "zod";

export const MAX_STAFF_NOTE = 2000;

/** The internal note: optional, for staff only. Pure. */
export const reviewSchema = z.object({ staffNote: z.string().trim().max(MAX_STAFF_NOTE, "At most 2,000 characters.") });
export type ReviewValues = z.infer<typeof reviewSchema>;
