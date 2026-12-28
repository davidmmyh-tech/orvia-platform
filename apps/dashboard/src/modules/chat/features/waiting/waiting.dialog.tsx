import { errorKeyOf } from "@orvistra/api-client/form";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@orvistra/ui/ui/accordion";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useT } from "@/lib/i18n";
import { ReviewFrameProvider } from "@/lib/review/review-frame";
import { ReviewPlaceProvider, useReviewPlace } from "@/lib/review/review-place";
import { ROLE_IDS } from "@/lib/roles/role-ids";
import { WorkCard } from "../../shared/work-card";
import type { Waiting } from "../../shared/use-waiting";
import { useWaitingRows } from "./use-waiting";
import type { WaitingRow } from "./waiting-rules";

type RoleId = (typeof ROLE_IDS)[number];
const roleOf = (role: string): RoleId => ((ROLE_IDS as readonly string[]).includes(role) ? (role as RoleId) : "chat");

/**
 * Everything in the workspace that waits for the person, work asked for outside this chat included
 * (ai-and-chat.md, What's waiting for me): a row each, a campaign's drafts as one, opening the same
 * card the chat shows. What is answered here stays, as it stands now, until the list is closed. The
 * Tasks page stays the full list of the team's work. UI only; see useWaiting.
 */
export function WaitingDialog({ workspaceId, waiting, onClose }: { workspaceId: string; waiting: Waiting; onClose: () => void }) {
  const { t } = useT();
  const { rows, open, toggle } = useWaitingRows(waiting);
  // Opened over a chat: what holds a draft there holds it here, and no other card can be led to from a list on top of it.
  const { hold } = useReviewPlace();
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent closeLabel={t("ui.close")} className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader className="pe-10 text-start">
          <DialogTitle>{t("chat.waiting.title")}</DialogTitle>
          <DialogDescription>{t("chat.waiting.intro")}</DialogDescription>
        </DialogHeader>
        <div className="relative -mx-1 min-h-0 flex-1 space-y-3 overflow-y-auto p-1">
          {waiting.isError && (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  {t("chat.waiting.failed")} {t(errorKeyOf(waiting.error))}
                </p>
                <Button variant="outline" size="sm" loading={waiting.isFetching} onClick={() => void waiting.refetch()}>
                  {t("chat.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {waiting.isPending ? (
            <Loader inline label={t("chat.waiting.loading")} />
          ) : rows.length > 0 ? (
            <Accordion type="single" collapsible value={open} onValueChange={toggle} className="rounded-xl border border-border">
              {rows.map((row) => (
                <AccordionItem key={row.key} value={row.key} className="px-3">
                  <AccordionTrigger className="py-3">
                    <RowTitle row={row} />
                  </AccordionTrigger>
                  <AccordionContent className="pb-3">
                    <ReviewPlaceProvider value={{ hold, show: null }}>
                      <ReviewFrameProvider value="in_row">
                        <WorkCard workspaceId={workspaceId} kind={row.kind} id={row.id} />
                      </ReviewFrameProvider>
                    </ReviewPlaceProvider>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          ) : (
            !waiting.isError && <p className="py-6 text-center text-muted-foreground">{t("chat.waiting.empty")}</p>
          )}
        </div>
        <Button asChild variant="ghost" size="sm" className="-ms-2 w-fit">
          <Link to="/w/$workspaceId/team/tasks" params={{ workspaceId }}>
            {t("chat.waiting.tasks")}
            <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
          </Link>
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function RowTitle({ row }: { row: WaitingRow }) {
  const { t, locale } = useT();
  const count = new Intl.NumberFormat(locale);
  const role = roleOf(row.role);
  return (
    <span className="flex min-w-0 flex-1 items-start gap-2">
      <AgentAvatar id={role} size={24} />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 flex-1 basis-40">
          <span className="block text-[13px] font-normal text-muted-foreground">
            {/* A campaign is everyone's, and a draft of the team's work is told by its role. */}
            {[...(row.kind === "campaign" ? [] : [t(`roles.${role}.name`)]), ...(row.kind === "task" ? [] : [t(`chat.waiting.kind.${row.kind}`)])].join(" · ")}
          </span>
          {row.title && (
            <span className="line-clamp-2">
              <bdi>{row.title}</bdi>
            </span>
          )}
        </span>
        {row.review > 0 && <Badge variant="warn">{row.review === 1 ? t("chat.waiting.review") : t("chat.waiting.review.many", { count: count.format(row.review) })}</Badge>}
        {row.stopped > 0 && <Badge variant="bad">{row.stopped === 1 ? t("chat.waiting.stopped") : t("chat.waiting.stopped.many", { count: count.format(row.stopped) })}</Badge>}
        {row.review + row.stopped === 0 && <Badge variant="off">{t("chat.waiting.answered")}</Badge>}
      </span>
    </span>
  );
}
