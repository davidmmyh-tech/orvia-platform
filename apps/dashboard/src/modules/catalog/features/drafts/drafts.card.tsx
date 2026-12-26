import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { toast } from "@orvistra/ui/ui/sonner";
import { useState } from "react";
import { PausedWay } from "@/lib/flow/paused-way";
import { useT } from "@/lib/i18n";
import { isDraftRunning } from "../../shared/catalog-queries";
import type { ProductDraft } from "../../shared/catalog.service";
import { ChangeError, Part } from "../../shared/parts";
import { AskDraftsDialog } from "./ask.dialog";
import { wordsLine } from "./drafts.schema";
import { ReviewDraftDialog } from "./review.dialog";
import { useDiscardDraft, useDrafts } from "./use-drafts";

/**
 * The Store manager on the products pages (commerce/store-manager.md): the way to ask, and what it
 * is working on or has ready for the person's answer. With a product, only that product's draft.
 * Approving one says where it went and that nothing was published.
 * It waits for the page's own read of the store, which says what is wrong when that fails.
 * UI only; see useDrafts.
 */
export function DraftsCard({ workspaceId, productId, leftBytes, onApproved }: { workspaceId: string; productId?: string; leftBytes: number | null; onApproved: (productId: string, created: boolean) => void }) {
  const { t } = useT();
  const { catalog, drafts, items, archived } = useDrafts(workspaceId, productId);
  const [asking, setAsking] = useState(false);
  const [reviewing, setReviewing] = useState<string | null>(null);
  if (!catalog.isSuccess || archived) return null;
  const one = productId !== undefined;
  const reviewed = items.find((draft) => draft.id === reviewing);

  return (
    <Part
      id="store-manager"
      title={t("catalog.draft.title")}
      intro={t(one ? "catalog.draft.intro.product" : "catalog.draft.intro")}
      action={
        <Button variant="outline" size="sm" disabled={one && items.length > 0} onClick={() => setAsking(true)}>
          {t(one ? "catalog.draft.ask.open.product" : "catalog.draft.ask.open")}
        </Button>
      }
    >
      {drafts.isPending ? (
        <Loader label={t("catalog.draft.loading")} />
      ) : drafts.isError ? (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-error">
          <span>
            {t("catalog.draft.loadFailed")} {t(errorKeyOf(drafts.error))}
          </span>
          <Button variant="outline" size="sm" onClick={() => void drafts.refetch()}>
            {t("common.retry")}
          </Button>
        </p>
      ) : (
        items.length > 0 && (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {items.map((draft) => (
              <DraftRow key={draft.id} workspaceId={workspaceId} draft={draft} showKind={!one} onReview={() => setReviewing(draft.id)} />
            ))}
          </ul>
        )
      )}
      <AskDraftsDialog workspaceId={workspaceId} productId={productId} leftBytes={leftBytes} open={asking} onOpenChange={setAsking} />
      {reviewed && (
        <ReviewDraftDialog
          workspaceId={workspaceId}
          draft={reviewed}
          catalog={catalog.data}
          onClose={() => setReviewing(null)}
          onApproved={(id, created) => {
            setReviewing(null);
            // Said once it is approved: where it went, and that approving published nothing (the route opens a new product).
            toast(t(created ? "catalog.draft.approved.new" : "catalog.draft.approved.product"), { id: `draft-approved:${id}`, description: t(created ? "catalog.draft.approved.new.detail" : "catalog.draft.approved.product.detail") });
            onApproved(id, created);
          }}
        />
      )}
    </Part>
  );
}

function DraftRow({ workspaceId, draft, showKind, onReview }: { workspaceId: string; draft: ProductDraft; showKind: boolean; onReview: () => void }) {
  const { t } = useT();
  const discard = useDiscardDraft(workspaceId);
  const name = wordsLine(draft.words) || t("catalog.draft.picturesOnly");
  const running = isDraftRunning(draft);
  const ready = !running && draft.decision === "open" && draft.proposal !== null;
  return (
    <li className="space-y-1 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            <span className="truncate">{name}</span>
            {showKind && <Badge variant="chip">{t(draft.productId ? "catalog.draft.row.existing" : "catalog.draft.row.new")}</Badge>}
          </p>
          {running ? (
            <Loader inline label={t("catalog.draft.row.running")} />
          ) : ready ? (
            <p className="text-sm text-muted-foreground">{t("catalog.draft.row.ready")}</p>
          ) : (
            <div className="space-y-2">
              <p role="alert" className="text-sm font-semibold text-error">
                {t(`catalog.draft.error.${draft.error ?? "failed"}`)}
              </p>
              <PausedWay workspaceId={workspaceId} reason={draft.error} />
            </div>
          )}
        </div>
        {/* The action keeps its place whatever the state, so the row does not jump when the draft arrives. */}
        {ready ? (
          <Button size="sm" aria-label={t("catalog.draft.row.reviewNamed", { name })} onClick={onReview}>
            {t("catalog.draft.row.review")}
          </Button>
        ) : (
          <Button variant="outline" size="sm" className={running ? "invisible" : undefined} loading={discard.isPending} aria-label={t("catalog.draft.row.discardNamed", { name })} onClick={() => discard.mutate(draft.id)}>
            {t("catalog.draft.row.discard")}
          </Button>
        )}
      </div>
      {discard.error ? <ChangeError error={discard.error} /> : null}
    </li>
  );
}
