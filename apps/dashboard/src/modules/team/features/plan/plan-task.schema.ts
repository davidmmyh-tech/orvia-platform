/**
 * The form rules of a plan task's text. Mirrors the API's EditPlanTaskDto (TASK_WHAT_MAX in
 * plan-rules.ts), which checks again.
 */
import { z } from "zod";

export const TASK_WHAT_MAX = 300;

export const planTaskSchema = z.object({
  what: z
    .string()
    .trim()
    .min(1, { error: "validation.required" })
    .max(TASK_WHAT_MAX, { error: "validation.tooLong" }),
});

export type PlanTaskValues = z.infer<typeof planTaskSchema>;
