import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { ApiError } from "@/lib/api";
import { filesKey } from "@/lib/files/files-queries";
import { taskWorkQuery } from "../../shared/task-queries";
import type { TaskWork } from "../../shared/task.service";
import { askKey, isOver, onAsksChange, pendingOf, readAsk, writeAsk } from "./video-place-rules";

/**
 * The video asked for one place (videos.md, On the store): a template's video setting, or a custom
 * page's video block. The place remembers the task it asked for while that task is open, in this
 * tab (so closing the window, or reading the page again, loses nothing), follows it as the team
 * works, and forgets it once it is over: approved, discarded, or gone. `place` names the place
 * within the workspace; null is no place (nothing is remembered). `kept` is how long the place's
 * name means the same place: `tab` (a setting's path: kept in the tab's storage) or `page` (a name
 * that lasts only while this page stands, as a canvas's element: kept in memory). `asked` is a task the
 * team was asked for this place some other way (the fill action's film, sites/fill.md), followed
 * while the person asked for none here themselves. No markup.
 */
export function useVideoPlace(workspaceId: string, place: string | null, kept: "tab" | "page" = "tab", asked: string | null = null) {
  const inTab = kept === "tab";
  const queryClient = useQueryClient();
  const key = place === null ? null : askKey(workspaceId, place);
  const own = useSyncExternalStore(onAsksChange, () => (key === null ? null : readAsk(key, inTab)));
  const taskId = own ?? asked;
  const work = useQuery({ ...taskWorkQuery(workspaceId, taskId ?? ""), enabled: taskId !== null });
  /** The task is no longer there to follow. */
  const gone = work.error instanceof ApiError && work.error.status === 404;
  const over = gone || (work.data !== undefined && isOver(work.data.status));

  const forget = useCallback(() => {
    if (key !== null) writeAsk(key, null, inTab);
  }, [key, inTab]);
  const remember = useCallback(
    (asked: TaskWork) => {
      if (key === null) return;
      // Shown at once as it was answered; read again as it moves.
      queryClient.setQueryData(taskWorkQuery(workspaceId, asked.taskId).queryKey, asked);
      writeAsk(key, asked.taskId, inTab);
    },
    [key, inTab, queryClient, workspaceId],
  );
  // Over: the video, if one was approved, is in the files to choose; the place waits on nothing.
  useEffect(() => {
    if (taskId !== null && over) forget();
  }, [taskId, over, forget]);

  return {
    /** The task this place asked for and still waits on; null when there is none. */
    taskId: over ? null : taskId,
    /** That task, as last read. */
    work,
    /** What the place says meanwhile; null with nothing asked. */
    pending: taskId === null || over ? null : pendingOf(work.data?.status),
    remember,
    forget,
    /** Its video was approved: the place waits on nothing, and the files are read again so the video can be chosen. */
    done: () => {
      forget();
      void queryClient.invalidateQueries({ queryKey: filesKey(workspaceId) });
    },
  };
}

export type VideoPlace = ReturnType<typeof useVideoPlace>;
