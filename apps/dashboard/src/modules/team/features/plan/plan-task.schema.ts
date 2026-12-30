/**
 * The form rules of a plan task's text and of a plan's direction. Mirrors the API's EditPlanTaskDto
 * (TASK_WHAT_MAX in plan-rules.ts) and EditPlanDirectionDto, which check again.
 */
import { z } from "zod";
import { CAMPAIGN_STYLES } from "../../shared/campaign-styles";

export const TASK_WHAT_MAX = 300;

export const planTaskSchema = z.object({
  what: z
    .string()
    .trim()
    .min(1, { error: "validation.required" })
    .max(TASK_WHAT_MAX, { error: "validation.tooLong" }),
});

export type PlanTaskValues = z.infer<typeof planTaskSchema>;

/** Mirrors the API's `DIRECTION_MAX` (task-brief-rules.ts), which checks again. An empty direction is allowed: it clears it. */
export const DIRECTION_MAX = 600;

export const planDirectionSchema = z.object({
  direction: z.string().trim().max(DIRECTION_MAX, { error: "validation.tooLong" }),
  /** The look; none on a plan from before looks until one is picked. */
  style: z.enum(CAMPAIGN_STYLES).optional(),
});

export type PlanDirectionValues = z.infer<typeof planDirectionSchema>;
