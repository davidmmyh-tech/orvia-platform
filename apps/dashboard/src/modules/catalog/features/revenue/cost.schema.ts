/** What a campaign cost. It mirrors the API's `SetCampaignCostDto` (more than nothing, up to MONEY_MAX); the API checks again. Pure. */
import { z } from "zod";
import { toMinor } from "../../shared/catalog-rules";

/** MONEY_MAX in the API's catalog-rules.ts, in minor units. */
export const COST_MAX = 1_000_000_000;

/** Empty takes the cost away. */
export const costSchema = (minorUnits: number) =>
  z.object({
    cost: z.string().refine((typed) => {
      const minor = toMinor(typed, minorUnits);
      return minor === null || (minor !== undefined && minor > 0 && minor <= COST_MAX);
    }, { error: "catalog.variant.notAnAmount" }),
  });
export type CostValues = z.infer<ReturnType<typeof costSchema>>;
