/**
 * The looks a campaign can have (plan-and-tasks.md, The look), in the order they are offered. The
 * list is the API's (campaign-styles.ts), which checks it again; the names are in messages.ts. Pure.
 */
import type { components } from "@orvistra/api-client";

export type CampaignStyle = components["schemas"]["CampaignStyle"];

export const CAMPAIGN_STYLES = ["natural", "minimal", "bold", "dark", "golden", "editorial", "retro", "night", "tech", "fresh", "paper", "craft", "festive"] as const satisfies readonly CampaignStyle[];
// Fails to compile when the API has a look this list lacks.
const every: Exclude<CampaignStyle, (typeof CAMPAIGN_STYLES)[number]> extends never ? true : false = true;
void every;

/** The look a proposal's payload names, or null. */
export const campaignStyleOf = (value: unknown): CampaignStyle | null => CAMPAIGN_STYLES.find((id) => id === value) ?? null;
