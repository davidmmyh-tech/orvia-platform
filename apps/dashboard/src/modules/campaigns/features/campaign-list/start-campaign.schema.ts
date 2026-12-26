/**
 * The start-a-campaign form's rules. Mirrors the API's bound on a campaign's goal (MAX_GOAL_LENGTH
 * in campaign-rules.ts), which the API checks again when the chat's card is confirmed.
 */
import { z } from "zod";
import { requiredText } from "@/lib/form/fields";

export const MAX_GOAL_LENGTH = 500;

export const startCampaignSchema = z.object({ goal: requiredText(MAX_GOAL_LENGTH) });

export type StartCampaignValues = z.infer<typeof startCampaignSchema>;
