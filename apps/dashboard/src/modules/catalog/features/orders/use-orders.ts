import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { orderCountsQuery, ordersQuery } from "../../shared/orders-queries";
import type { OrderStatus } from "../../shared/orders.service";

/** The orders list's data: what waits, and the orders under the chosen status and words. No markup. */

const SEARCH_DELAY_MS = 300;

export function useOrders(workspaceId: string) {
  const [status, setStatus] = useState<OrderStatus | "all">("all");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const orders = useInfiniteQuery({
    ...ordersQuery(workspaceId, { status: status === "all" ? undefined : status, q }),
    // The rows of the last filter stay while the next ones load, so the table keeps its height.
    placeholderData: (previous) => previous,
  });
  const counts = useQuery(orderCountsQuery(workspaceId));
  const narrowed = status !== "all" || q !== "";
  return {
    orders,
    counts,
    items: orders.data?.pages.flatMap((page) => page.items) ?? [],
    status,
    setStatus,
    typed,
    setTyped,
    narrowed,
    clear: () => {
      setStatus("all");
      setTyped("");
      setQ("");
    },
  };
}
