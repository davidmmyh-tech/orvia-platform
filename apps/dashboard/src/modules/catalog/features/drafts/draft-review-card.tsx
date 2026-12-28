import { Button } from "@orvistra/ui/ui/button";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, PenLine, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { PictureTile } from "@/lib/files/picture-tile";
import { RateOutput } from "@/lib/feedback/rate-output";
import { PausedWay } from "@/lib/flow/paused-way";
import { useT } from "@/lib/i18n";
import { ChangesForm } from "@/lib/review/changes-form";
import { ReviewBadge, ReviewCard, ReviewChanging, ReviewEffect, ReviewMaking, ReviewUnread, ReviewWaits } from "@/lib/review/review-card";
import { useReviewHold } from "@/lib/review/review-place";
import { isDraftRunning } from "../../shared/catalog-queries";
import { localText } from "../../shared/catalog-rules";
import type { Catalog, DraftGroup, ProductDraft, ProductProposal } from "../../shared/catalog.service";
import { ChangeError, Fact } from "../../shared/parts";
import { DraftNumbers } from "./draft-numbers";
import { wordsLine } from "./drafts.schema";
import { useDraftReview, useShownDraft } from "./use-drafts";

const GROUPS = ["texts", "details", "variants", "pictures"] as const satisfies readonly DraftGroup[];

/**
 * A product the Store manager drafted, as a card in the chat (ai-and-chat.md, Reviewing in the
 * chat; commerce/store-manager.md): its name, price, stock and pictures (for a product that
 * exists, what each number becomes), what approving does and
 * what it would still lack, and the same answers as on the products page. Changes go to one part
 * of the draft at a time, as there. Leaving out a proposed category or spec, and every detail, is
 * on the products page, one click away. UI only; see useShownDraft and useDraftReview.
 */
export function DraftReviewCard({ workspaceId, draftId }: { workspaceId: string; draftId: string }) {
  const { draft, catalog, error, retry } = useShownDraft(workspaceId, draftId);
  if (!draft || !catalog) return <ReviewUnread workId={draftId} error={error} onRetry={retry} />;
  return <Card workspaceId={workspaceId} draft={draft} catalog={catalog} />;
}

function Card({ workspaceId, draft, catalog }: { workspaceId: string; draft: ProductDraft; catalog: Catalog }) {
  const { t, locale } = useT();
  const [asking, setAsking] = useState(false);
  const [group, setGroup] = useState<DraftGroup>("texts");
  const groupId = useId();
  const review = useDraftReview(workspaceId, draft);
  const hold = useReviewHold(draft.id);
  const { proposal } = draft;
  const running = isDraftRunning(draft);
  const ready = !running && draft.decision === "open" && proposal !== null;
  // A draft that leaves the name as it is has none of its own: the product's says which one it is.
  const title = (proposal && localText(proposal.title, locale)) || (draft.product && localText(draft.product.title, locale)) || wordsLine(draft.words) || t("catalog.draft.picturesOnly");
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  return (
    <ReviewCard
      workId={draft.id}
      role="store"
      title={title}
      badge={<ReviewBadge state={running ? "making" : ready ? "waiting" : draft.decision === "applied" ? "approved" : draft.decision === "discarded" ? "discarded" : "failed"} />}
      phase={running ? "making" : ready ? "ready" : "settled"}
      hold={hold}
    >
      {running ? (
        <ReviewMaking label={t("catalog.draft.row.running")} />
      ) : ready ? (
        <>
          {draft.error && (
            <p role="alert" className="text-[13px] text-error">
              {t("catalog.draft.review.redoFailed")} {t(`catalog.draft.error.${draft.error}`)}
            </p>
          )}
          <Preview workspaceId={workspaceId} draft={draft} proposal={proposal} catalog={catalog} />
          {!asking && hold?.why !== "changing" && (
            <ReviewEffect>
              {draft.approves && <p>{t(`catalog.draft.approves.${draft.approves}`)}</p>}
              {draft.product?.saleEnds && <p>{t("catalog.draft.approves.saleEnds")}</p>}
              {newNames(proposal).length > 0 && <p>{t("catalog.draft.approves.creates", { names: list.format(newNames(proposal).map((name) => localText(name, locale))) })}</p>}
              {draft.missing.length > 0 && (
                <p>
                  {t("catalog.draft.review.missing")} {list.format(draft.missing.map((missing) => t(`catalog.draft.missing.${missing}`)))}.
                </p>
              )}
            </ReviewEffect>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-muted-foreground tabular-nums">{t("catalog.draft.review.credits", { credits: new Intl.NumberFormat(locale).format(draft.credits) })}</p>
            <RateOutput workspaceId={workspaceId} kind="product_draft" outputId={draft.id} />
          </div>
          {asking ? (
            <ChangesForm workspaceId={workspaceId} send={(note) => review.redo.mutateAsync({ group, note })} onClose={() => setAsking(false)}>
              <div className="space-y-1.5">
                <Label htmlFor={groupId}>{t("catalog.draft.changes.part")}</Label>
                <Select value={group} onValueChange={(value) => setGroup(value as DraftGroup)}>
                  <SelectTrigger id={groupId} className="w-full sm:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GROUPS.map((each) => (
                      <SelectItem key={each} value={each}>
                        {t(`catalog.draft.group.${each}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[13px] text-muted-foreground">{t("catalog.draft.changes.part.hint")}</p>
              </div>
            </ChangesForm>
          ) : hold?.why === "changing" ? (
            <ReviewChanging by={hold.by} />
          ) : (
            <div className="space-y-2">
              <ChangeError error={review.approve.error ?? review.discard.error} />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" loading={review.approve.isPending} disabled={review.busy || hold !== null} aria-label={t("review.approve.named", { title })} onClick={() => review.approve.mutate({ category: false, specs: new Set() })}>
                  <Check aria-hidden />
                  {t("review.approve")}
                </Button>
                <Button variant="outline" size="sm" disabled={review.busy} aria-label={t("review.changes.named", { title })} onClick={() => setAsking(true)}>
                  <PenLine aria-hidden />
                  {t("review.changes")}
                </Button>
                <Discard title={title} review={review} />
                <ReviewWaits hold={hold} />
              </div>
            </div>
          )}
        </>
      ) : draft.decision === null ? (
        <div className="space-y-2">
          <p role="alert" className="text-[13px] font-semibold text-error">
            {t(`catalog.draft.error.${draft.error ?? "failed"}`)}
          </p>
          <PausedWay workspaceId={workspaceId} reason={draft.error} />
          <ChangeError error={review.discard.error} />
          <Discard title={title} review={review} />
        </div>
      ) : (
        <p className="text-[13px] text-muted-foreground">{t(draft.decision === "applied" ? "catalog.draft.decided.applied" : "catalog.draft.decided.discarded")}</p>
      )}
      <Button asChild variant="ghost" size="sm" className="-ms-2">
        {draft.productId ? (
          <Link to="/w/$workspaceId/products/$productId" params={{ workspaceId, productId: draft.productId }} aria-label={t("review.open.named", { title })}>
            {t("review.open")}
            <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
          </Link>
        ) : (
          <Link to="/w/$workspaceId/products" params={{ workspaceId }} aria-label={t("review.open.named", { title })}>
            {t("review.open")}
            <ArrowUpRight aria-hidden className="rtl:-scale-x-100" />
          </Link>
        )}
      </Button>
    </ReviewCard>
  );
}

/** What approving would create beside the product: a category and specs the store does not have yet. */
const newNames = (proposal: ProductProposal) => [...(proposal.category?.name ? [proposal.category.name] : []), ...proposal.specs.flatMap((spec) => (spec.key !== null && spec.name ? [spec.name] : []))];

function Discard({ title, review }: { title: string; review: ReturnType<typeof useDraftReview> }) {
  const { t } = useT();
  return (
    <Button variant="ghost" size="sm" loading={review.discard.isPending} disabled={review.busy} aria-label={t("review.discard.named", { title })} onClick={() => review.discard.mutate()}>
      <Trash2 aria-hidden />
      {t("review.discard")}
    </Button>
  );
}

/** The product as it was drafted, in short: its pictures, description, price, stock and options. */
function Preview({ workspaceId, draft, proposal, catalog }: { workspaceId: string; draft: ProductDraft; proposal: ProductProposal; catalog: Catalog }) {
  const { t, locale } = useT();
  const description = localText(proposal.description, locale);
  const units = new Intl.ListFormat(locale, { type: "unit" });
  return (
    <div className="space-y-2">
      {proposal.pictures.length > 0 && (
        <ul aria-label={t("catalog.draft.group.pictures")} className="flex flex-wrap gap-2">
          {proposal.pictures.map((picture, at) => (
            <li key={picture.fileId}>
              <PictureTile workspaceId={workspaceId} fileId={picture.fileId} name={t("catalog.pictures.nth", { n: at + 1 })} className="size-20" />
            </li>
          ))}
        </ul>
      )}
      {description && (
        <p dir="auto" className="line-clamp-4 text-sm whitespace-pre-line">
          {description}
        </p>
      )}
      <dl className="divide-y divide-border text-sm [&>div]:py-1.5">
        <DraftNumbers draft={draft} proposal={proposal} catalog={catalog} />
        {proposal.options.map((option, at) => (
          <Fact key={at} label={localText(option.name, locale)}>
            {units.format(option.values.map((value) => localText(value, locale)))}
          </Fact>
        ))}
      </dl>
    </div>
  );
}
