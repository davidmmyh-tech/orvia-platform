import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useRealtimeEvent } from "@/lib/realtime";
import { mySupportQuery, supportConversationQuery } from "../../shared/support-queries";
import { markSupportRead, writeToSupport, type SupportConversation } from "../../shared/support.service";

/** Where a support email's link leaves word to open the panel (the `/support` route sets it). */
export const OPEN_HELP_KEY = "orvistra.help.open";

function openedFromLink(): boolean {
  try {
    const asked = window.sessionStorage.getItem(OPEN_HELP_KEY) === "1";
    window.sessionStorage.removeItem(OPEN_HELP_KEY);
    return asked;
  } catch {
    return false;
  }
}

/**
 * The Help panel's data (support-chat.md): the user's conversation, kept current by the live
 * connection; writing, which starts one when none is open; an earlier one read on its own; staff's
 * answer marked read while the panel shows it. No markup.
 */
export function useHelp(workspaceId: string | null) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(openedFromLink);
  const [viewing, setViewing] = useState<string | null>(null);
  const mine = useQuery(mySupportQuery);
  const earlier = useQuery({ ...supportConversationQuery(viewing ?? ""), enabled: viewing !== null });

  const readAgain = () => void queryClient.invalidateQueries({ queryKey: ["support"] });
  useRealtimeEvent("support.changed", readAgain);
  useRealtimeEvent("ready", readAgain);

  const write = useMutation({
    mutationFn: (line: { body: string; picture: File | null }) => writeToSupport({ ...line, workspaceId: workspaceId!, page: window.location.pathname }),
    onSuccess: (conversation: SupportConversation) => {
      queryClient.setQueryData(mySupportQuery.queryKey, (old) => (old ? { ...old, current: conversation } : old));
      setViewing(null);
    },
  });

  const read = useMutation({ mutationFn: markSupportRead, onSuccess: readAgain });
  const current = mine.data?.current ?? null;
  const { mutate: markRead, isPending: marking } = read;
  // Staff's answer is read once the panel shows it.
  useEffect(() => {
    if (open && current?.unread && !marking) markRead(current.id);
  }, [open, current?.id, current?.unread, marking, markRead]);

  return {
    open,
    setOpen,
    mine,
    current,
    unread: current?.unread ?? false,
    viewing,
    view: setViewing,
    earlier,
    write,
    canWrite: workspaceId !== null,
  };
}
