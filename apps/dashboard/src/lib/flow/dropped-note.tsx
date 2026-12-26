import type { components } from "@orvistra/api-client";
import { useT } from "../i18n";

export type DroppedPart = components["schemas"]["DroppedPart"];

/**
 * What of the work the team wrote could not be prepared (ai-and-chat.md, Proposals): a line for
 * each thing that is missing, on a chat's card and under a plan's task. `alone`: nothing of the
 * work could be prepared, so there is no card; it says so, and that nothing started. Draws
 * nothing when nothing was lost. UI only.
 */
export function DroppedNote({ dropped, alone = false, className }: { dropped: readonly DroppedPart[]; alone?: boolean; className?: string }) {
  const { t } = useT();
  if (dropped.length === 0) return null;
  return (
    <div role="note" className={`space-y-1 rounded-xl bg-tone-warn px-3 py-2 text-[13px] text-tone-warn-foreground ${className ?? ""}`}>
      {alone ? <p>{t("flow.dropped.none")}</p> : dropped.map((part) => <p key={part}>{t(`flow.dropped.${part}`)}</p>)}
    </div>
  );
}
