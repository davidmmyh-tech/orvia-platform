import { useQuery } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import { taskListQuery } from "./task-queries";

/**
 * Beside the Tasks link in the side menu (plan-and-tasks.md, Tasks): how many tasks wait for the
 * person, as Orders and Messages count theirs: the API's count (`needsYou` of `task_list`), read
 * with the list the notices already keep fresh. Nothing while it loads, when it fails or when none
 * wait: the link itself still works, and the Tasks page shows every state.
 */
export function TasksBadge({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const waiting = useQuery(taskListQuery(workspaceId, {})).data?.needsYou ?? 0;
  if (waiting === 0) return null;
  const count = new Intl.NumberFormat(locale).format(waiting);
  return (
    <span className="ms-auto rounded-full bg-primary px-2 py-0.5 text-xs font-medium tabular-nums text-primary-foreground" aria-label={t(waiting === 1 ? "team.tasks.badge.one" : "team.tasks.badge", { count })}>
      {count}
    </span>
  );
}
