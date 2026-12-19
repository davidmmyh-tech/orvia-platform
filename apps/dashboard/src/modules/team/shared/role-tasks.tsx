import { formatNumber } from "@orvistra/content";
import { useT } from "@/lib/i18n";
import type { TeamRole } from "./team.service";

/** Where a role's open tasks are, the one that needs the person first. */
const PARTS = ["inReview", "working", "queued", "waiting", "failed"] as const;
/** What needs nothing from the person: said quietly. */
const QUIET = PARTS.filter((key) => key !== "inReview");

/** A role's open tasks as text, for a name tag's label: "2 to review, 1 queued". Empty when it has none. */
export function useRoleTasksText(): (tasks: TeamRole["tasks"]) => string {
  const { t, locale } = useT();
  return (tasks) =>
    PARTS.filter((key) => tasks[key] > 0)
      .map((key) => t(`team.room.count.${key}`, { count: formatNumber(tasks[key], locale) }))
      .join(t("team.room.count.join"));
}

/**
 * Where a role's open tasks are (team-roles.md, The room). Only what waits for the person asks
 * for attention: a framed marker with a soft beat (still under reduced motion). Working, queued,
 * waiting and failed are one quiet line. Nothing when it has none.
 */
export function RoleTasks({ tasks, className }: { tasks: TeamRole["tasks"]; className?: string }) {
  const { t, locale } = useT();
  const quiet = QUIET.filter((key) => tasks[key] > 0);
  if (tasks.inReview === 0 && quiet.length === 0) return null;
  return (
    <span className={`flex flex-col items-center gap-0.5 ${className ?? ""}`}>
      {tasks.inReview > 0 && (
        <span className="relative inline-flex">
          <span aria-hidden className="absolute inset-0 rounded-full border-2 border-tone-warn-foreground motion-safe:animate-ping motion-safe:[animation-duration:2.4s]" />
          <span className="relative rounded-full border-2 border-tone-warn-foreground bg-tone-warn px-2.5 py-0.5 text-[13px] font-semibold text-tone-warn-foreground">
            {t("team.room.count.inReview", { count: formatNumber(tasks.inReview, locale) })}
          </span>
        </span>
      )}
      {quiet.length > 0 && (
        <span className="text-xs font-normal text-muted-foreground">{quiet.map((key) => t(`team.room.count.${key}`, { count: formatNumber(tasks[key], locale) })).join(t("team.room.count.others"))}</span>
      )}
    </span>
  );
}
