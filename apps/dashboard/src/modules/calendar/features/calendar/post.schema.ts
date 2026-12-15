/**
 * The form rules of a post. Mirrors the API's SavePostDto (POST_CAPTION_MAX, POST_CTA_MAX,
 * POST_HASHTAGS_MAX in post-rules.ts), which checks again and tidies the hashtags. The day and
 * time are the person's own clock; the form sends one instant.
 */
import { z } from "zod";

export const POST_CAPTION_MAX = 5000;
export const POST_CTA_MAX = 300;
export const POST_HASHTAGS_MAX = 30;
/** The form's word for "no channel chosen". */
export const NO_CHANNEL = "none";

/** The hashtags a person typed in one line, as the list that is sent. */
export const hashtagList = (typed: string): string[] => typed.split(/[\s,]+/).filter((tag) => tag.replace(/#/g, "") !== "");

export const postSchema = z.object({
  /** A channel of the brief, or NO_CHANNEL. */
  channel: z.string(),
  caption: z.string().trim().min(1, { error: "validation.required" }).max(POST_CAPTION_MAX, { error: "validation.tooLong" }),
  callToAction: z.string().trim().max(POST_CTA_MAX, { error: "validation.tooLong" }),
  /** One line, each hashtag after a space. */
  hashtags: z.string().refine((typed) => hashtagList(typed).length <= POST_HASHTAGS_MAX, { error: "validation.tooLong" }),
  /** `YYYY-MM-DD`: a post always has a day. */
  day: z.string().min(1, { error: "validation.required" }),
  /** `HH:mm`, or "" for the default time of a chosen day. */
  time: z.string(),
});

export type PostValues = z.infer<typeof postSchema>;
