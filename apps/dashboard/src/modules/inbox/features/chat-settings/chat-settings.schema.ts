/**
 * The chat settings form's rules (sites/messages.md). The hours are checked by the same rules the
 * API's `chatHoursSchema` (`@orvistra/templates`) applies, through the shared week-hours helpers;
 * this adds only where a day's problem shows. Pure.
 */
import { type DayKey, dayProblem, type Span, SPANS_PER_DAY, WEEK, type WeekDays } from "@orvistra/ui/lib/week-hours";
import { z } from "zod";

/** The form: the switch and the hours. A day's problem is a message key under that day. */
export const chatSettingsSchema = z.object({
  enabled: z.boolean(),
  hours: z.object({
    days: z.object(
      Object.fromEntries(
        WEEK.map((day) => [
          day,
          z
            .array(z.object({ from: z.string(), to: z.string() }))
            .max(SPANS_PER_DAY)
            .superRefine((spans, ctx) => {
              const problem = dayProblem(spans);
              if (problem) ctx.addIssue({ code: "custom", message: `ui.hours.error.${problem}` });
            }),
        ]),
      ) as unknown as Record<DayKey, z.ZodType<Span[]>>,
    ),
  }),
});
export type ChatSettingsValues = { enabled: boolean; hours: { days: WeekDays } };
