import { toast } from "@orvistra/ui/ui/sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { chatOfAll, useChatWay } from "@/lib/chat-way";
import { workEnded } from "@/lib/flow/work-ended";
import { useT } from "@/lib/i18n";
import { type ReadyToasts, settleReadyToasts, shortTitle } from "@/lib/notices";
import { draftsQuery, isDraftRunning } from "../../shared/catalog-queries";
import { type DraftNotice, draftNotices, type SeenDrafts, seenDrafts } from "./draft-notice-rules";

/** How often the drafts are read while none is being made: soon enough to hear of one a teammate asked for. */
const IDLE_REFRESH_MS = 30_000;
/** While one is being made: the drafts' own pace. */
const RUNNING_REFRESH_MS = 3_000;

/**
 * Tells the person, on any page of the workspace, when the Store manager's drafts move
 * (commerce/store-manager.md, Notices): one started, one ready to look at, one that failed, each as
 * a toast with the way to the products page, where drafts are answered; a "ready" one goes once its draft is answered,
 * and leads to its card in the chat that asked for it (not told to a person looking at that chat). Draws nothing itself;
 * a draft that ended has used credits, so those left are read again with it.
 * Mounted once per workspace by the shell, with `key` the workspace.
 */
export function DraftToasts({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { looking, open: openChat } = useChatWay(workspaceId);
  const drafts = useQuery({ ...draftsQuery(workspaceId), refetchInterval: (query) => (query.state.data?.some(isDraftRunning) ? RUNNING_REFRESH_MS : IDLE_REFRESH_MS) });
  const seen = useRef<SeenDrafts | null>(null);
  const ready = useRef<ReadyToasts>(new Map());
  const items = drafts.data;

  useEffect(() => {
    if (!items) return;
    const notices = draftNotices(seen.current, items);
    seen.current = seenDrafts(items);
    if (notices.some((notice) => notice.kind !== "started")) workEnded(queryClient, workspaceId);
    const tell = (notice: DraftNotice, toastId = `draft:${notice.kind}:${notice.drafts.map((draft) => draft.id).join(",")}`) => {
      const [first] = notice.drafts;
      const one = notice.drafts.length === 1 && first;
      const chatId = notice.kind === "ready" ? chatOfAll(notice.drafts) : null;
      if (chatId && looking(chatId)) return;
      const show = notice.kind === "failed" ? toast.error : toast;
      show(one ? t(`catalog.notice.${notice.kind}`) : t(`catalog.notice.${notice.kind}.many`, { count: String(notice.drafts.length) }), {
        // One toast per draft and state: read twice, it is told once.
        id: toastId,
        description: one && one.words ? `${t("roles.store.name")}: ${shortTitle(one.words)}` : t("roles.store.name"),
        action: { label: t(`catalog.notice.${notice.kind}.open`), onClick: () => (chatId && first ? openChat(chatId, first.id) : void navigate({ to: "/w/$workspaceId/products", params: { workspaceId } })) },
      });
      if (notice.kind === "ready") ready.current.set(toastId, notice.drafts.map((draft) => draft.id));
    };
    // An answered draft leaves the list; one with a part asked again is being made.
    const open = new Set(items.filter((draft) => draft.status === "done" && draft.decision === "open").map((draft) => draft.id));
    settleReadyToasts(ready.current, open, (toastId, left) => tell({ kind: "ready", drafts: items.filter((draft) => left.includes(draft.id)) }, toastId));
    notices.forEach((notice) => tell(notice));
  }, [items, looking, navigate, openChat, queryClient, t, workspaceId]);

  return null;
}
