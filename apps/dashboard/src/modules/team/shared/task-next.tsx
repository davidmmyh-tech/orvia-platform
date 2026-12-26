import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { campaignQuery } from "@/modules/campaigns";
import { isDirect } from "./task-rules";
import type { TaskWork } from "./task.service";

/**
 * What happens to a draft once it is approved, by what it is, with the way there
 * (plan-and-tasks.md, Reviewing a draft): a campaign's posts are on the calendar once the campaign
 * is created, which is when every task of it is approved (its state is the API's answer, read
 * here), and its pictures go with them; work that is kept is in the files; a page is a draft of
 * the store until a person publishes it. Nothing for a draft that is not approved, or that leads
 * nowhere (a text another task starts from). UI only.
 */
export function AfterApproval({ workspaceId, work }: { workspaceId: string; work: TaskWork }) {
  const { t } = useT();
  const { draft, campaignId } = work;
  const approved = work.status === "approved" && draft !== null;
  const posts = (draft?.posts.length ?? 0) > 0;
  const pictures = work.make === null && (draft?.pictures.length ?? 0) > 0;
  /** Whether its posts are on the calendar is the campaign's state, never worked out from the tasks here. */
  const campaign = useQuery({ ...campaignQuery(workspaceId, campaignId ?? ""), enabled: approved && campaignId !== null && (posts || pictures) });
  if (!approved) return null;

  const note = (text: string, link: ReactNode) => (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-subtle px-3 py-2">
      <p className="min-w-0 flex-1 text-[13px]">{text}</p>
      {link}
    </div>
  );
  const open = (label: string, to: "/w/$workspaceId/calendar" | "/w/$workspaceId/files") => (
    <Button asChild variant="outline" size="sm">
      <Link to={to} params={{ workspaceId }}>
        {label}
        <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
      </Link>
    </Button>
  );

  // A landing page: the store's, and a draft until it is published there.
  if (draft.pageId)
    return note(
      t("team.next.page"),
      <Button asChild variant="outline" size="sm">
        <Link to="/w/$workspaceId/website/pages/$pageId" params={{ workspaceId, pageId: draft.pageId }}>
          {t("team.work.page.open")}
          <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
        </Link>
      </Button>,
    );
  // Kept when it was approved: shots and a full 3D model asked for directly, and every video.
  if (work.make === "video") return note(t("team.video.note.kept"), open(t("team.next.files"), "/w/$workspaceId/files"));
  if (work.make !== null && isDirect(work)) return note(t("team.product.note.kept"), open(t("team.next.files"), "/w/$workspaceId/files"));
  if (campaignId && (posts || pictures)) {
    // Until the campaign's state is known, nothing is promised either way.
    if (!campaign.data) return null;
    if (campaign.data.state === "created") return note(t(posts ? "team.next.posts.created" : "team.next.pictures.created"), open(t("team.next.calendar"), "/w/$workspaceId/calendar"));
    return note(
      t(posts ? "team.next.posts.waiting" : "team.next.pictures.waiting"),
      <Button asChild variant="outline" size="sm">
        <Link to="/w/$workspaceId/campaigns/$campaignId/plan" params={{ workspaceId, campaignId }}>
          {t("team.next.plan")}
          <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
        </Link>
      </Button>,
    );
  }
  return null;
}
