import { toast } from "@orvistra/ui/ui/sonner";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";
import { shortTitle } from "@/lib/notices";
import { draftsQuery, isDraftRunning } from "../../shared/catalog-queries";
import { type DraftNotice, draftNotices, type SeenDrafts, seenDrafts } from "./draft-notice-rules";

/** How often the drafts are read while none is being made: soon enough to hear of one a teammate asked for. */
const IDLE_REFRESH_MS = 30_000;
/** While one is being made: the drafts' own pace. */
const RUNNING_REFRESH_MS = 3_000;

/**
 * Tells the person, on any page of the workspace, when the Store manager's drafts move
 * (commerce/store-manager.md, Notices): one started, one ready to look at, one that failed, each as
 * a toast with the way to the products page, where drafts are answered. Draws nothing itself.
 * Mounted once per workspace by the shell, with `key` the workspace.
 */
export function DraftToasts({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const navigate = useNavigate();
  const drafts = useQuery({ ...draftsQuery(workspaceId), refetchInterval: (query) => (query.state.data?.some(isDraftRunning) ? RUNNING_REFRESH_MS : IDLE_REFRESH_MS) });
  const seen = useRef<SeenDrafts | null>(null);
  const items = drafts.data;

  useEffect(() => {
    if (!items) return;
    const notices = draftNotices(seen.current, items);
    seen.current = seenDrafts(items);
    const tell = (notice: DraftNotice) => {
      const [first] = notice.drafts;
      const one = notice.drafts.length === 1 && first;
      const show = notice.kind === "failed" ? toast.error : toast;
      show(one ? t(`catalog.notice.${notice.kind}`) : t(`catalog.notice.${notice.kind}.many`, { count: String(notice.drafts.length) }), {
        // One toast per draft and state: read twice, it is told once.
        id: `draft:${notice.kind}:${notice.drafts.map((draft) => draft.id).join(",")}`,
        description: one && one.words ? `${t("roles.store.name")}: ${shortTitle(one.words)}` : t("roles.store.name"),
        action: { label: t(`catalog.notice.${notice.kind}.open`), onClick: () => void navigate({ to: "/w/$workspaceId/products", params: { workspaceId } }) },
      });
    };
    notices.forEach(tell);
  }, [items, navigate, t, workspaceId]);

  return null;
}
