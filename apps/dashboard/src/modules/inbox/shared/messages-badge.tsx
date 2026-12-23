import { useQuery } from "@tanstack/react-query";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { formatCount } from "./message-rules";
import { unreadQuery } from "./inbox-queries";

/**
 * Beside the Messages link: how many messages are not opened yet. Nothing while it loads, when it
 * fails or when none wait: the link itself still works, and the messages page shows every state.
 */
export function MessagesBadge({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const open = useFlag("store_messages");
  const unread = useQuery({ ...unreadQuery(workspaceId), enabled: open });
  const count = unread.data?.unread ?? 0;
  if (!open || count === 0) return null;
  return (
    <span className="ms-auto rounded-full bg-primary px-2 py-0.5 text-xs font-medium tabular-nums text-primary-foreground" aria-label={t("inbox.nav.badge", { count: formatCount(count, locale) })}>
      {formatCount(count, locale)}
    </span>
  );
}
