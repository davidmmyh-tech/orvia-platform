/**
 * The start-a-campaign form's rules. Mirrors the API's StartCampaignDto (MAX_GOAL_LENGTH in
 * campaign-rules.ts), which checks again.
 */
import { z } from "zod";
import { requiredText } from "@/lib/form/fields";

export const MAX_GOAL_LENGTH = 500;

export const startCampaignSchema = z.object({ goal: requiredText(MAX_GOAL_LENGTH) });

export type StartCampaignValues = z.infer<typeof startCampaignSchema>;
