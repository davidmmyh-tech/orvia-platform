import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Clapperboard } from "lucide-react";
import { useState } from "react";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";
import { roleOutputsQuery } from "../../shared/role-queries";
import { namedByMake } from "../../shared/task-rules";
import { TaskReviewDialog } from "../../shared/task-review.dialog";
import { useTaskStatus } from "../../shared/task-status";
import type { TaskWork } from "../../shared/task.service";
import { VideoAsk } from "./video-ask";

/** The picture that stands for a video: its poster once made, else the first picture it is made of; an icon when there is none, or it is gone. */
function Thumb({ workspaceId, work }: { workspaceId: string; work: TaskWork }) {
  const fileId = work.draft?.fileId ?? work.sourceFileIds[0] ?? null;
  const [gone, setGone] = useState<string | null>(null);
  return (
    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-subtle text-muted-foreground">
      {fileId && gone !== fileId ? <img src={fileUrl(workspaceId, { id: fileId, hasThumbnail: true })} alt="" loading="lazy" decoding="async" onError={() => setGone(fileId)} className="size-full object-cover" /> : <Clapperboard aria-hidden className="size-5" />}
    </span>
  );
}

/**
 * The video studio (videos.md, Pages): the Videographer's own page, where it is asked for a short
 * video made from pictures of the business, with every video it was asked for under it, a
 * campaign's included. A video opens in a window to review: it is played, then approved, sent
 * back with a note (made again, charged again) or, when it was asked here, discarded. `leftBytes`
 * is the storage the account has left, for pictures added while asking; null when it has no limit. UI only.
 */
export function VideoPage({ workspaceId, leftBytes }: { workspaceId: string; leftBytes: number | null }) {
  const { t } = useT();
  const statusOf = useTaskStatus();
  const work = useQuery(roleOutputsQuery(workspaceId, "video"));
  const [open, setOpen] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const role = t("roles.video.name");

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Button asChild variant="ghost" size="sm" className="-ms-2">
          <Link to="/w/$workspaceId/team" params={{ workspaceId }}>
            <ArrowLeft aria-hidden className="rtl:rotate-180" />
            {t("team.history.back")}
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <AgentAvatar id="video" size={44} />
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-2xl font-semibold">{t("team.video.studio.title")}</h1>
            <p className="max-w-prose text-muted-foreground">{t("team.video.studio.intro", { role })}</p>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <section aria-labelledby="studio-new" className="space-y-4 rounded-2xl border bg-card p-5">
          <h2 id="studio-new" className="text-lg font-semibold">
            {t("team.video.studio.new")}
          </h2>
          <VideoAsk workspaceId={workspaceId} leftBytes={leftBytes} onAsked={() => setAsked(true)} />
          {/* Always there, so being asked moves nothing. */}
          <p role="status" className="min-h-5 text-[13px] font-semibold text-brand-text">
            {asked ? t("team.video.studio.asked") : ""}
          </p>
        </section>

        <section aria-labelledby="studio-videos" className="space-y-3">
          <h2 id="studio-videos" className="text-lg font-semibold">
            {t("team.video.studio.videos")}
          </h2>
          {work.isPending ? (
            <div className="flex justify-center py-10">
              <Loader label={t("team.work.loading")} />
            </div>
          ) : work.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                {t("team.work.loadFailed")}
                <Button variant="outline" size="sm" onClick={() => void work.refetch()}>
                  {t("team.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : work.data.outputs.length === 0 ? (
            <p className="rounded-2xl border border-dashed px-5 py-10 text-center text-muted-foreground">{t("team.video.studio.none")}</p>
          ) : (
            <ul aria-label={t("team.video.studio.videos")} className="space-y-2">
              {work.data.outputs.map((each) => {
                // Asked here, it is named by what it is; a campaign's is named by what its plan asked for.
                const title = namedByMake(each) ? t("team.product.make.video") : each.what;
                const { tone, text: status } = statusOf(each);
                const about = [
                  t(`team.video.shape.${each.shape ?? "tall"}`),
                  each.brief?.video ? t("team.brief.scenes.count", { count: String(each.brief.video.scenes.length) }) : null,
                  each.campaignTitle ? t("team.video.row.campaign", { campaign: each.campaignTitle }) : null,
                ];
                return (
                  <li key={each.taskId}>
                    <button
                      type="button"
                      aria-label={t("team.video.studio.openOne", { task: title, status })}
                      onClick={() => setOpen(each.taskId)}
                      className="flex min-h-20 w-full items-center gap-3 rounded-xl border bg-card p-3 text-start outline-none transition-colors hover:bg-subtle focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/20"
                    >
                      <Thumb workspaceId={workspaceId} work={each} />
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span dir="auto" className="block truncate font-semibold">
                          {title}
                        </span>
                        <span dir="auto" className="block truncate text-[13px] text-muted-foreground">
                          {about.filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <Badge variant={tone}>{status}</Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {open && <TaskReviewDialog workspaceId={workspaceId} taskId={open} roleId="video" onClose={() => setOpen(null)} />}
    </div>
  );
}
