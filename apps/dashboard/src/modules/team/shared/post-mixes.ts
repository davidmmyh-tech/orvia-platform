/**
 * The mixes a campaign's posts can have (posts-and-calendar.md, How posts are written), in the order
 * they are offered. The list is the API's (post-kinds.ts), which checks it again; the names are in messages.ts. Pure.
 */
import type { components } from "@orvistra/api-client";

export type PostMix = components["schemas"]["PostMix"];

export const POST_MIXES = ["steady", "launch", "sale", "season", "hello"] as const satisfies readonly PostMix[];
// Fails to compile when the API has a mix this list lacks.
const every: Exclude<PostMix, (typeof POST_MIXES)[number]> extends never ? true : false = true;
void every;
