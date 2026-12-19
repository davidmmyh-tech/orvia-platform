import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Box, Image as ImageIcon } from "lucide-react";
import { useState } from "react";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";
import { roleOutputsQuery } from "../../shared/role-queries";
import { isMoving } from "../../shared/task-queries";
import { TaskReviewDialog } from "../../shared/task-review.dialog";
import { TASK_TONE } from "../../shared/task-work";
import type { TaskWork } from "../../shared/task.service";
import { ProductAsk } from "./product-ask";

/** Where a request stands, in the studio's words: a preview and a full model are told apart. */
function standing(work: TaskWork): "preview" | "full" | "makingFull" | null {
  if (work.make !== "model3d") return null;
  if (work.status === "in_review") return work.draft?.preview ? "preview" : "full";
  return work.full && isMoving(work.status) ? "makingFull" : null;
}

/** The picture that stands for a request: a shot, or the product as it is modelled; an icon until there is one, or once it is gone. */
function Thumb({ workspaceId, work }: { workspaceId: string; work: TaskWork }) {
  const fileId = work.draft?.pictures[0]?.fileId ?? work.cleanFileIds[0] ?? work.sourceFileIds[0] ?? null;
  const [gone, setGone] = useState<string | null>(null);
  const Icon = work.make === "model3d" ? Box : ImageIcon;
  return (
    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-subtle text-muted-foreground">
      {fileId && gone !== fileId ? <img src={fileUrl(workspaceId, { id: fileId, hasThumbnail: true })} alt="" loading="lazy" decoding="async" onError={() => setGone(fileId)} className="size-full object-cover" /> : <Icon aria-hidden className="size-5" />}
    </span>
  );
}

/**
 * The product studio (team-roles.md, The Product designer): the page where the Product designer
 * is asked for product shots or a 3D model, with everything that was asked under it. A request
 * opens in a window to review: a preview is approved into the full model or tried again with a
 * note, a result is kept or discarded. Downloading is on the Files page. `leftBytes` is the
 * storage the account has left, for photos added while asking; null when it has no limit. UI only.
 */
export function ProductPage({ workspaceId, leftBytes }: { workspaceId: string; leftBytes: number | null }) {
  const { t } = useT();
  const work = useQuery(roleOutputsQuery(workspaceId, "product"));
  const [open, setOpen] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const role = t("roles.product.name");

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
          <AgentAvatar id="product" size={44} />
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-2xl font-semibold">{t("team.product.studio.title")}</h1>
            <p className="max-w-prose text-muted-foreground">{t("team.product.studio.intro", { role })}</p>
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <section aria-labelledby="studio-new" className="space-y-4 rounded-2xl border bg-card p-5">
          <h2 id="studio-new" className="text-lg font-semibold">
            {t("team.product.studio.new")}
          </h2>
          <ProductAsk workspaceId={workspaceId} leftBytes={leftBytes} onAsked={() => setAsked(true)} />
          {/* Always there, so being asked moves nothing. */}
          <p role="status" className="min-h-5 text-[13px] font-semibold text-brand-text">
            {asked ? t("team.product.studio.asked") : ""}
          </p>
        </section>

        <section aria-labelledby="studio-requests" className="space-y-3">
          <h2 id="studio-requests" className="text-lg font-semibold">
            {t("team.product.studio.requests")}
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
            <p className="rounded-2xl border border-dashed px-5 py-10 text-center text-muted-foreground">{t("team.product.studio.none")}</p>
          ) : (
            <ul aria-label={t("team.product.studio.requests")} className="space-y-2">
              {work.data.outputs.map((each) => {
                const title = each.make ? t(`team.product.make.${each.make}`) : each.what;
                const stands = standing(each);
                const status = stands ? t(`team.product.standing.${stands}`) : t(`team.task.status.${each.status}`);
                return (
                  <li key={each.taskId}>
                    <button
                      type="button"
                      aria-label={t("team.product.studio.openOne", { task: title, status })}
                      onClick={() => setOpen(each.taskId)}
                      className="flex min-h-20 w-full items-center gap-3 rounded-xl border bg-card p-3 text-start outline-none transition-colors hover:bg-subtle focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/20"
                    >
                      <Thumb workspaceId={workspaceId} work={each} />
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block font-semibold">{title}</span>
                        <span dir="auto" className="block truncate text-[13px] text-muted-foreground">
                          {each.what || t("team.product.from", { count: String(each.sourceFileIds.length) })}
                        </span>
                      </span>
                      <Badge variant={stands === "makingFull" ? "info" : TASK_TONE[each.status]}>{status}</Badge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {open && <TaskReviewDialog workspaceId={workspaceId} taskId={open} roleId="product" onClose={() => setOpen(null)} />}
    </div>
  );
}
