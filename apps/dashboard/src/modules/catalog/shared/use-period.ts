import { useState } from "react";
import type { SalesPeriod } from "./orders.service";
import { rangeOk } from "./period-view";

/** The period a numbers page shows (sales, revenue). A range is asked for only once both its days make sense. No markup. */
export function usePeriod() {
  const [period, setPeriod] = useState<SalesPeriod>("30d");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const ranged = period === "range";
  const ready = !ranged || rangeOk(first, last);
  return { period, setPeriod, first, setFirst, last, setLast, ranged, ready, badRange: ranged && first !== "" && last !== "" && !ready, query: ranged ? { period, first, last } : { period } };
}
export type PeriodState = ReturnType<typeof usePeriod>;
