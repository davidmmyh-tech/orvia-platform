import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { salesQuery } from "../../shared/orders-queries";
import type { SalesPeriod } from "../../shared/orders.service";
import { rangeOk } from "./sales-view";

/** The sales page's data for the period picked. A range is asked for only once both days make sense. No markup. */
export function useSales(workspaceId: string) {
  const [period, setPeriod] = useState<SalesPeriod>("30d");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const ranged = period === "range";
  const ok = !ranged || rangeOk(first, last);
  const sales = useQuery({ ...salesQuery(workspaceId, ranged ? { period, first, last } : { period }), enabled: ok });
  return { sales, period, setPeriod, first, setFirst, last, setLast, badRange: ranged && first !== "" && last !== "" && !ok };
}
