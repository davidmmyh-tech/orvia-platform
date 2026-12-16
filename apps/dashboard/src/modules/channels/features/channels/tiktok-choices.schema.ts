/**
 * The form rules of TikTok's choices. Mirrors the API's SetTiktokChoicesDto, which checks the
 * audience against what the account allows: nothing is chosen for the person, and they must agree.
 */
import { z } from "zod";

export const tiktokChoicesSchema = z.object({
  /** One of the account's audiences, in TikTok's own value. "" until chosen. */
  audience: z.string().min(1, { error: "validation.required" }),
  allowComments: z.boolean(),
  agreed: z.boolean().refine((value) => value, { error: "validation.required" }),
});

export type TiktokChoicesValues = z.infer<typeof tiktokChoicesSchema>;

/** TikTok's audience values this app has words for (`channels.tiktok.audience.*`); any other is shown as it is. */
export const KNOWN_AUDIENCES = ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"] as const;
export type KnownAudience = (typeof KNOWN_AUDIENCES)[number];
export const isKnownAudience = (value: string): value is KnownAudience => (KNOWN_AUDIENCES as readonly string[]).includes(value);
