import { useQuery } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import { formatCount } from "./order-rules";
import { orderCountsQuery } from "./orders-queries";

/**
 * Beside the Orders link: how many orders wait to be approved. Nothing while it loads, when it fails
 * or when none wait: the link itself still works, and the orders page shows every state.
 */
export function OrdersBadge({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const counts = useQuery(orderCountsQuery(workspaceId));
  const waiting = counts.data?.received ?? 0;
  if (waiting === 0) return null;
  return (
    <span className="ms-auto rounded-full bg-primary px-2 py-0.5 text-xs font-medium tabular-nums text-primary-foreground" aria-label={t("orders.nav.badge", { count: formatCount(waiting, locale) })}>
      {formatCount(waiting, locale)}
    </span>
  );
}
