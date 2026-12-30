/**
 * The shots a scene of a video can be filmed as (videos.md, One-shot videos), in the order they are
 * offered. The list is the API's (video-shots.ts), which checks it again; the names are in messages.ts. Pure.
 */
import type { components } from "@orvistra/api-client";

export type VideoShot = components["schemas"]["VideoShot"];

export const VIDEO_SHOTS = ["push", "pull", "arc", "rise", "slide", "overhead", "light", "steam", "cold", "breeze", "settle", "held"] as const satisfies readonly VideoShot[];
// Fails to compile when the API has a shot this list lacks.
const every: Exclude<VideoShot, (typeof VIDEO_SHOTS)[number]> extends never ? true : false = true;
void every;
