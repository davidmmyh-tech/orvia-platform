import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import { Switch } from "@orvistra/ui/ui/switch";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, PenLine, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { RateOutput } from "@/lib/feedback/rate-output";
import { PausedWay } from "@/lib/flow/paused-way";
import { useT } from "@/lib/i18n";
import { ChangesForm } from "@/lib/review/changes-form";
import { ReviewBadge, ReviewCard, ReviewChanging, ReviewEffect, ReviewMaking, ReviewUnread, ReviewWaits } from "@/lib/review/review-card";
import { type ReviewHold, useReviewHold } from "@/lib/review/review-place";
import { isFillRunning } from "../../shared/site-queries";
import type { SiteFill, StoreSite } from "../../shared/site.service";
import { StoreFrame } from "../../shared/store-frame";
import { type Template, templateOf } from "../../shared/template";
import { fillErrorKey, proposedByGroup } from "./fill.schema";
import { type FillReview, useFillReview, useProposedPreview, useProposedStore } from "./use-fill-review";

/**
 * What the Web designer made of a store's site, as a card in the chat (ai-and-chat.md, Reviewing in
 * the chat; sites/fill.md). On a public store it is a proposal: the store's own preview with it,
 * what it changes, and the answers, which are the owner's and admins'. On a draft store it was
 * written straight into the site, and there is nothing to approve. UI only; see useFillReview.
 */
export function FillReviewCard({ workspaceId, fillId, onReplaced }: { workspaceId: string; fillId: string; onReplaced?: () => void }) {
  const { t } = useT();
  const review = useFillReview(workspaceId, fillId, onReplaced);
  const fill = review.fill.data;
  const hold = useReviewHold(fill?.id ?? null, fillId);
  if (!fill) return <ReviewUnread workId={fillId} error={review.fill.error} onRetry={() => void review.fill.refetch()} />;
  const running = isFillRunning(fill);
  const open = !running && fill.proposal === "open";
  const failed = !running && fill.status === "failed" && fill.proposal === null;
  const title = t("site.review.fill.title");
  return (
    <ReviewCard
      workId={fill.id}
      role="web"
      title={title}
      badge={<ReviewBadge state={running ? "making" : open ? "waiting" : fill.proposal === "applied" ? "approved" : fill.proposal === "discarded" ? "discarded" : failed ? "failed" : "done"} />}
      phase={running ? "making" : open ? "ready" : "settled"}
      hold={hold}
    >
      {running ? (
        <ReviewMaking label={t("site.fill.running")} />
      ) : open ? (
        <Proposal workspaceId={workspaceId} fill={fill} title={title} review={review} hold={hold} />
      ) : failed ? (
        <div className="space-y-2">
          <p role="alert" className="text-[13px] font-semibold text-error">
            {t("site.fill.failed")} {t(fillErrorKey(fill.error))}
          </p>
          <PausedWay workspaceId={workspaceId} reason={fill.error} />
        </div>
      ) : (
        <div className="space-y-1 text-[13px] text-muted-foreground">
          <p>{t(fill.proposal === "applied" ? "site.proposal.approved" : fill.proposal === "discarded" ? "site.review.fill.discarded" : "site.review.fill.written")}</p>
          {fill.picturesAsked > 0 && <p>{t("site.fill.pictures.made", { made: fill.pictures, asked: fill.picturesAsked })}</p>}
          {fill.videos.length > 0 && <p>{t("site.fill.videos.asked", { count: fill.videos.length })}</p>}
          {fill.videoError !== null && (
            <p>
              {t("site.fill.videos.none")} {t(fillErrorKey(fill.videoError))}
            </p>
          )}
          <p>{t("site.fill.creditsUsed", { credits: fill.credits })}</p>
        </div>
      )}
      <Button asChild variant="ghost" size="sm" className="-ms-2">
        <Link to="/w/$workspaceId/website/editor" params={{ workspaceId }}>
          {t("site.review.fill.open")}
          <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
        </Link>
      </Button>
    </ReviewCard>
  );
}

/** An open proposal: the store with it, what it changes, and what can be answered. */
function Proposal({ workspaceId, fill, title, review, hold }: { workspaceId: string; fill: SiteFill; title: string; review: FillReview; hold: ReviewHold | null }) {
  const { t } = useT();
  const { site, link } = useProposedStore(workspaceId);
  const template = site.data ? templateOf(site.data) : null;
  if (site.isPending) return <Loader inline label={t("site.editor.preview.loading")} />;
  if (site.isError || !template)
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-error">
        {/* A template newer than this page: the page is what is old. */}
        <p>{site.isError ? `${t("site.editor.loadFailed")} ${t(errorKeyOf(site.error))}` : t("site.editor.outOfDate")}</p>
        <Button variant="outline" size="sm" onClick={() => (site.isError ? void site.refetch() : window.location.reload())}>
          {t(site.isError ? "common.retry" : "site.editor.reload")}
        </Button>
      </div>
    );
  return <Changes workspaceId={workspaceId} fill={fill} title={title} review={review} hold={hold} site={site.data} template={template} link={link} />;
}

function Changes({ workspaceId, fill, title, review, hold, site, template, link }: { workspaceId: string; fill: SiteFill; title: string; review: FillReview; hold: ReviewHold | null; site: StoreSite; template: Template; link: ReturnType<typeof useProposedStore>["link"] }) {
  const { t, locale } = useT();
  const [asking, setAsking] = useState(false);
  const [pictures, setPictures] = useState(false);
  const picturesId = useId();
  const setFrame = useProposedPreview(site, fill.proposed ?? NOTHING, link.data);
  const { approve, discard, change, busy } = review;
  const error = approve.error ?? discard.error;
  return (
    <>
      {/* Changes were asked for and could not be made: what was proposed before is here as it was. */}
      {fill.status === "failed" && (
        <p role="alert" className="text-[13px] text-error">
          {t("site.review.fill.kept")} {t(fillErrorKey(fill.error))}
        </p>
      )}
      <StoreFrame link={link} title={t("site.review.fill.preview")} setFrame={setFrame} />
      <div className="text-[13px]">
        <p className="text-muted-foreground">{t("site.proposal.changes")}</p>
        <ul className="list-disc ps-5">
          {proposedByGroup(template, fill.proposed ?? NOTHING, locale).map((group) => (
            <li key={group.group}>{t("site.proposal.group", { group: group.group, settings: group.settings.join(locale === "ar" ? "، " : ", ") })}</li>
          ))}
        </ul>
        {fill.picturesAsked > 0 && <p className="mt-1">{t("site.fill.pictures.made", { made: fill.pictures, asked: fill.picturesAsked })}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">{t("site.fill.creditsUsed", { credits: fill.credits })}</p>
        <RateOutput workspaceId={workspaceId} kind="site_fill" outputId={fill.id} />
      </div>
      {!site.canEdit ? (
        <ReviewEffect>
          <p>{t("review.managers")}</p>
        </ReviewEffect>
      ) : asking ? (
        <ChangesForm workspaceId={workspaceId} send={(note) => change.mutateAsync({ note, pictures })} onClose={() => setAsking(false)}>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor={picturesId} className="text-sm font-medium">
                {t("site.review.fill.pictures")}
              </label>
              <Switch id={picturesId} aria-describedby={`${picturesId}-hint`} checked={pictures} onCheckedChange={setPictures} />
            </div>
            <p id={`${picturesId}-hint`} className="text-[13px] text-muted-foreground">
              {t("site.review.fill.pictures.hint")}
            </p>
          </div>
        </ChangesForm>
      ) : hold?.why === "changing" ? (
        <ReviewChanging by={hold.by} />
      ) : (
        <>
          <ReviewEffect>
            <p>{t("site.review.fill.approves")}</p>
          </ReviewEffect>
          {error != null && (
            <p role="alert" className="text-[13px] text-error">
              {t("site.proposal.failed")} {t(errorKeyOf(error))}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={approve.isPending} disabled={busy || hold !== null} aria-label={t("review.approve.named", { title })} onClick={() => approve.mutate()}>
              <Check aria-hidden />
              {t("review.approve")}
            </Button>
            <Button variant="outline" size="sm" disabled={busy} aria-label={t("review.changes.named", { title })} onClick={() => setAsking(true)}>
              <PenLine aria-hidden />
              {t("review.changes")}
            </Button>
            <Button variant="ghost" size="sm" loading={discard.isPending} disabled={busy} aria-label={t("review.discard.named", { title })} onClick={() => discard.mutate()}>
              <Trash2 aria-hidden />
              {t("review.discard")}
            </Button>
            <ReviewWaits hold={hold} />
          </div>
        </>
      )}
    </>
  );
}

const NOTHING: Readonly<Record<string, unknown>> = {};
