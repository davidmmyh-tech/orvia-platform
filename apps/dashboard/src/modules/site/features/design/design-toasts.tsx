import { toast } from "@orvistra/ui/ui/sonner";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";
import { designsQuery } from "../../shared/designs-queries";
import { designNotices, isDesignOpen, type SeenDesigns, seenDesigns } from "./design-notice-rules";

/** How often the requests are read while one is open: our designers move it over days, so a minute is soon enough. */
const OPEN_REFRESH_MS = 60_000;

/**
 * Tells the account's owner or an admin, on any page of the workspace, when our designers move
 * their custom design request (sites/custom-designs.md, Notices): accepted with its price,
 * accepted and started, ready, or declined, each as a toast with the way to the design page.
 * Reads again only while a request is open. Draws nothing itself. Mounted once per workspace by
 * the shell, with `key` the workspace, for those who may read the requests.
 */
export function DesignToasts({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const navigate = useNavigate();
  const designs = useQuery({ ...designsQuery(workspaceId), refetchInterval: (query) => (query.state.data?.requests.some(isDesignOpen) ? OPEN_REFRESH_MS : false) });
  const seen = useRef<SeenDesigns | null>(null);
  const requests = designs.data?.requests;

  useEffect(() => {
    if (!requests) return;
    const notices = designNotices(seen.current, requests);
    seen.current = seenDesigns(requests);
    for (const { kind, request } of notices) {
      const show = kind === "declined" ? toast.error : toast;
      show(t(`design.notice.${kind}`), {
        id: `design:${kind}:${request.id}`,
        description: t("design.title"),
        action: { label: t(`design.notice.${kind}.open`), onClick: () => void navigate({ to: "/w/$workspaceId/website/design", params: { workspaceId } }) },
      });
    }
  }, [requests, navigate, t, workspaceId]);

  return null;
}
