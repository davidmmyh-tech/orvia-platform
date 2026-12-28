import { customPagePath } from "@orvistra/templates";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Switch } from "@orvistra/ui/ui/switch";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, PenLine } from "lucide-react";
import { useId, useState } from "react";
import { RateOutput } from "@/lib/feedback/rate-output";
import { useT } from "@/lib/i18n";
import { ChangesForm } from "@/lib/review/changes-form";
import { ReviewBadge, ReviewCard, ReviewChanging, ReviewEffect, ReviewMaking, ReviewUnread } from "@/lib/review/review-card";
import { useReviewHold } from "@/lib/review/review-place";
import { StoreFrame } from "../../shared/store-frame";
import { pictureErrorKey, runErrorKey } from "./ask-designer.schema";
import { usePageReview } from "./use-page-review";

/**
 * A page the Web designer wrote for the store, as a card in the chat (ai-and-chat.md, Reviewing in
 * the chat): the page itself in the store's preview, its state, and asking for changes. It is
 * published on its own page, where that is confirmed, never from here; while a newer card asks for
 * it to be written again, this one no longer offers that. UI only; see usePageReview.
 */
export function PageReviewCard({ workspaceId, pageId }: { workspaceId: string; pageId: string }) {
  const { t, locale } = useT();
  const { page, run, link, going, change } = usePageReview(workspaceId, pageId);
  const [asking, setAsking] = useState(false);
  const [pictures, setPictures] = useState(false);
  const picturesId = useId();
  const hold = useReviewHold(pageId);
  if (!page.data || run.isPending)
    return (
      <ReviewUnread
        workId={pageId}
        error={page.error ?? run.error}
        onRetry={() => {
          void page.refetch();
          void run.refetch();
        }}
      />
    );
  const { state, canEdit, slug, revision, missing } = page.data;
  const title = page.data.title[locale] || page.data.title.en || page.data.title.ar;
  const last = run.data ?? null;
  const written = !missing.includes("body");
  const failed = last?.status === "failed" && !going;
  const changing = !going && hold?.why === "changing" ? hold : null;
  const toPublish = !going && !changing && canEdit && written && state !== "public";
  return (
    <ReviewCard
      workId={pageId}
      role="web"
      title={title}
      badge={going ? <ReviewBadge state="making" /> : failed && !written ? <ReviewBadge state="failed" /> : state === "public" ? <Badge variant="ok">{t("pages.review.public")}</Badge> : <ReviewBadge state="waiting" />}
      phase={going ? "making" : written && state !== "public" ? "ready" : "settled"}
      hold={hold}
    >
      {going ? (
        <ReviewMaking label={t("pages.designer.going")} />
      ) : (
        <>
          {failed && (
            <p role="alert" className="text-[13px] font-semibold text-error">
              {t("pages.designer.failed")} {t(runErrorKey(last.error))}
            </p>
          )}
          {/* The address changes with each version, so the frame never keeps an old one. */}
          {written && <StoreFrame key={revision} link={link} path={customPagePath(slug)} title={t("pages.review.preview", { title })} />}
          {last && last.status === "done" && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
              <p>
                {last.picturesAsked > 0 && `${t("pages.designer.pictures.made", { made: last.pictures, asked: last.picturesAsked })} `}
                {last.pictureError && `${t(pictureErrorKey(last.pictureError))} `}
                {t("pages.designer.credits", { credits: last.credits })}
              </p>
              <RateOutput workspaceId={workspaceId} kind="page_run" outputId={last.id} />
            </div>
          )}
          {asking ? (
            <ChangesForm workspaceId={workspaceId} send={(note) => change.mutateAsync({ note, pictures })} onClose={() => setAsking(false)}>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor={picturesId} className="text-sm font-medium">
                    {t("pages.designer.pictures.label")}
                  </label>
                  <Switch id={picturesId} aria-describedby={`${picturesId}-hint`} checked={pictures} onCheckedChange={setPictures} />
                </div>
                <p id={`${picturesId}-hint`} className="text-[13px] text-muted-foreground">
                  {t("pages.designer.pictures.hint.more")}
                </p>
              </div>
            </ChangesForm>
          ) : changing ? (
            <ReviewChanging by={changing.by} />
          ) : (
            <>
              <ReviewEffect>
                <p>{t(state === "public" ? "pages.review.effect.public" : state === "changed" ? "pages.review.effect.changed" : "pages.review.effect")}</p>
                {!canEdit && <p className="font-medium">{t("pages.review.managers")}</p>}
              </ReviewEffect>
            </>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant={toPublish ? "default" : "ghost"} size="sm" className={toPublish ? undefined : "-ms-2"}>
          <Link to="/w/$workspaceId/website/pages/$pageId" params={{ workspaceId, pageId }}>
            {t(toPublish ? "pages.review.openToPublish" : "pages.review.open")}
            <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
          </Link>
        </Button>
        {!going && !asking && !changing && canEdit && (
          <Button variant="outline" size="sm" aria-label={t("review.changes.named", { title })} onClick={() => setAsking(true)}>
            <PenLine aria-hidden />
            {t("review.changes")}
          </Button>
        )}
      </div>
    </ReviewCard>
  );
}
