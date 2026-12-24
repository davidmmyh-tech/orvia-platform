import { errorKeyOf } from "@orvistra/api-client/form";
import { CURRENCY, formatMoney } from "@orvistra/content";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { ExternalLink, ImageOff } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import {
  type DesignRequest,
  type DesignRequestStatus,
  designPictureUrl,
} from "../../shared/designs.service";
import { CancelDesignDialog, DesignChangesDialog } from "./design-dialogs";
import { usePayDesign } from "./use-design";

/** One tone per status (design skill): what needs the merchant is warn, done ok, refused bad, ended grey. */
export const DESIGN_STATUS_TONE: Record<
  DesignRequestStatus,
  "info" | "ok" | "warn" | "bad" | "off"
> = {
  submitted: "info",
  in_review: "info",
  awaiting_payment: "warn",
  in_progress: "info",
  ready: "warn",
  changes_requested: "info",
  delivered: "ok",
  declined: "bad",
  cancelled: "off",
};

/**
 * A design request with what it says now and what the merchant can do: pay, cancel, ask for the one
 * round of changes, open the templates. `receiptLink` and `templatesLink` are the app's links. UI only.
 */
export function DesignRequestCard({
  workspaceId,
  request,
  paymentsOpen,
  simulated,
  templatesLink,
  receiptLink,
}: {
  workspaceId: string;
  request: DesignRequest;
  paymentsOpen: boolean;
  simulated: boolean;
  templatesLink: (label: string) => ReactNode;
  receiptLink?: (paymentId: string, label: string) => ReactNode;
}) {
  const { t, locale } = useT();
  const [dialog, setDialog] = useState<"cancel" | "changes" | null>(null);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(iso));
  const price = request.price === null ? null : formatMoney(request.price, CURRENCY, locale);
  const free = request.paidWith === "free";
  const says = (() => {
    switch (request.status) {
      case "awaiting_payment":
        return t("design.says.awaiting_payment", {
          price: price ?? "",
          date: request.payBy ? date(request.payBy) : "",
        });
      case "in_progress":
        return t(free ? "design.says.in_progress.free" : "design.says.in_progress");
      case "ready":
        return t(request.changesAt ? "design.says.ready.changed" : "design.says.ready");
      default:
        return t(`design.says.${request.status}`);
    }
  })();

  return (
    <article
      aria-labelledby={`design-${request.id}`}
      className="space-y-5 rounded-2xl border bg-card p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`design-${request.id}`} className="text-lg font-semibold">
          {t("design.form.title")}
        </h2>
        <Badge variant={DESIGN_STATUS_TONE[request.status]}>
          {t(`design.status.${request.status}`)}
        </Badge>
      </header>
      <div className="space-y-2">
        <p>{says}</p>
        {request.status === "ready" && request.deliverBy && (
          <p className="text-[13px] text-muted-foreground">
            {t("design.says.ready.deliverBy", { date: date(request.deliverBy) })}
          </p>
        )}
        {request.status === "declined" && request.declineReason && (
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">{t("design.detail.reason")}: </span>
            <bdi>{request.declineReason}</bdi>
          </p>
        )}
      </div>

      {request.status === "awaiting_payment" && (
        <PayDesign
          workspaceId={workspaceId}
          request={request}
          paymentsOpen={paymentsOpen}
          simulated={simulated}
        />
      )}

      <div className="flex flex-wrap gap-2">
        {(request.status === "ready" || request.status === "delivered") &&
          templatesLink(t("design.templates"))}
        {request.canAskChanges && (
          <Button variant="outline" onClick={() => setDialog("changes")}>
            {t("design.changes.open")}
          </Button>
        )}
        {request.paymentId && receiptLink?.(request.paymentId, t("design.detail.receipt"))}
        {request.canCancel && (
          <Button variant="ghost" onClick={() => setDialog("cancel")}>
            {t("design.cancel.open")}
          </Button>
        )}
      </div>

      <dl className="grid gap-4 border-t pt-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">
            {t("design.detail.sent", { date: date(request.createdAt) })}
          </dt>
        </div>
        {(price || free) && (
          <div>
            <dt className="text-muted-foreground">{t("design.detail.price")}</dt>
            <dd className="font-medium tabular-nums">
              {free ? t("design.detail.paidWith.free") : price}
            </dd>
          </div>
        )}
        {request.pages.length > 0 && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{t("design.detail.pages")}</dt>
            <dd>{request.pages.map((page) => t(`design.page.${page}`)).join(" · ")}</dd>
          </div>
        )}
        {request.notes && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{t("design.detail.notes")}</dt>
            <dd className="whitespace-pre-line">
              <bdi>{request.notes}</bdi>
            </dd>
          </div>
        )}
        {request.changes && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{t("design.detail.changes")}</dt>
            <dd className="whitespace-pre-line">
              <bdi>{request.changes}</bdi>
            </dd>
          </div>
        )}
      </dl>

      <References workspaceId={workspaceId} request={request} />

      {dialog === "cancel" && (
        <CancelDesignDialog
          workspaceId={workspaceId}
          request={request}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "changes" && (
        <DesignChangesDialog
          workspaceId={workspaceId}
          requestId={request.id}
          onClose={() => setDialog(null)}
        />
      )}
    </article>
  );
}

function PayDesign({
  workspaceId,
  request,
  paymentsOpen,
  simulated,
}: {
  workspaceId: string;
  request: DesignRequest;
  paymentsOpen: boolean;
  simulated: boolean;
}) {
  const { t, locale } = useT();
  const pay = usePayDesign(workspaceId, request.id);
  if (request.checkoutUrl)
    return (
      <Alert>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          <span>{t("design.pay.pending")}</span>
          <Button asChild size="sm">
            <a href={request.checkoutUrl}>{t("design.pay.resume")}</a>
          </Button>
        </AlertDescription>
      </Alert>
    );
  if (!paymentsOpen)
    return (
      <Alert>
        <AlertDescription>{t("design.pay.closed")}</AlertDescription>
      </Alert>
    );
  return (
    <div className="space-y-3">
      {simulated && <p className="text-[13px] text-muted-foreground">{t("design.pay.test")}</p>}
      <div className="min-h-6" aria-live="polite">
        {(pay.failed || pay.error) && (
          <p role="alert" className="text-[13px] font-semibold text-error">
            {pay.error ? t(errorKeyOf(pay.error)) : t("design.pay.failed")}
          </p>
        )}
      </div>
      <Button loading={pay.pending} onClick={pay.pay}>
        {t("design.pay", { price: formatMoney(request.price ?? 0, CURRENCY, locale) })}
      </Button>
    </div>
  );
}

/** What the merchant sent: each reference's link, picture and note, by round. */
function References({ workspaceId, request }: { workspaceId: string; request: DesignRequest }) {
  const { t } = useT();
  if (request.references.length === 0) return null;
  return (
    <section className="space-y-3 border-t pt-5" aria-labelledby={`design-refs-${request.id}`}>
      <h3 id={`design-refs-${request.id}`} className="font-medium">
        {t("design.detail.references")}
      </h3>
      <ul className="grid gap-3 sm:grid-cols-2">
        {request.references.map((ref) => (
          <li key={ref.id} className="flex gap-3 rounded-xl border p-3">
            {ref.pictureId ? (
              <a
                href={designPictureUrl(workspaceId, request.id, ref.pictureId, false)}
                target="_blank"
                rel="noreferrer"
                className="shrink-0"
              >
                <img
                  src={designPictureUrl(workspaceId, request.id, ref.pictureId)}
                  alt=""
                  width={64}
                  height={64}
                  className="size-16 rounded-lg border object-cover"
                />
              </a>
            ) : ref.pictureRemoved ? (
              <span className="flex size-16 shrink-0 items-center justify-center rounded-lg border bg-subtle text-muted-foreground">
                <ImageOff aria-hidden className="size-5" />
                <span className="sr-only">{t("design.detail.pictureRemoved")}</span>
              </span>
            ) : null}
            <span className="min-w-0 space-y-1 text-sm">
              <span className="block">
                <bdi>{ref.note}</bdi>
              </span>
              {ref.url && (
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer nofollow"
                  className="flex items-center gap-1 text-[13px] text-brand-text underline-offset-2 hover:underline"
                >
                  <bdi dir="ltr" className="truncate">
                    {ref.url}
                  </bdi>
                  <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                </a>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
