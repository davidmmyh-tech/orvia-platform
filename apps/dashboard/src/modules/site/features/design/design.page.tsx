import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { DESIGN_STATUS_TONE, DesignRequestCard } from "./design-request.card";
import { NewDesignForm } from "./new-design.form";
import { useDesigns } from "./use-design";

/**
 * A store's custom design (sites/custom-designs.md): the request that has not ended with what the
 * merchant can do now, or the form to send one; earlier requests below. UI only; see use-design.
 */
export function DesignPage({
  workspaceId,
  back,
  templatesLink,
  receiptLink,
}: {
  workspaceId: string;
  back: (label: string) => ReactNode;
  templatesLink: (label: string) => ReactNode;
  receiptLink?: (paymentId: string, label: string) => ReactNode;
}) {
  const { t, locale } = useT();
  const designs = useDesigns(workspaceId);
  const header = (
    <header className="space-y-1">
      <div className="-ms-2">{back(t("design.back"))}</div>
      <h1 className="font-display text-2xl font-semibold">{t("design.title")}</h1>
      <p className="max-w-prose text-muted-foreground">{t("design.intro")}</p>
    </header>
  );

  if (designs.isPending)
    return (
      <div className="max-w-3xl space-y-6">
        {header}
        <PageLoader label={t("design.loading")} />
      </div>
    );
  if (designs.isError) {
    const refused = designs.error instanceof ApiError && designs.error.status === 403;
    return (
      <div className="max-w-3xl space-y-6">
        {header}
        <Alert variant={refused ? "default" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {refused
                ? t("design.refused")
                : `${t("design.loadFailed")} ${t(errorKeyOf(designs.error))}`}
            </span>
            {!refused && (
              <Button variant="outline" size="sm" onClick={() => void designs.refetch()}>
                {t("common.retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const { requests, open, freeDesigns, paymentsOpen, simulated } = designs.data;
  const current = requests.find((r) => r.endedAt === null);
  const past = requests.filter((r) => r !== current);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(iso));
  return (
    <div className="max-w-3xl space-y-6">
      {header}
      {freeDesigns > 0 && (
        <Alert variant="success">
          <AlertDescription>{t("design.free", { count: freeDesigns })}</AlertDescription>
        </Alert>
      )}
      {current ? (
        <DesignRequestCard
          workspaceId={workspaceId}
          request={current}
          paymentsOpen={paymentsOpen}
          simulated={simulated}
          templatesLink={templatesLink}
          receiptLink={receiptLink}
        />
      ) : open ? (
        <NewDesignForm workspaceId={workspaceId} />
      ) : (
        <Alert>
          <AlertDescription>{t("design.closed")}</AlertDescription>
        </Alert>
      )}
      {past.length > 0 && (
        <section className="space-y-3" aria-labelledby="design-past">
          <h2 id="design-past" className="text-lg font-semibold">
            {t("design.past.title")}
          </h2>
          <ul className="divide-y overflow-clip rounded-2xl border bg-card">
            {past.map((request) => (
              <li key={request.id} className="space-y-1 px-4 py-3">
                <span className="flex flex-wrap items-center gap-3">
                  <span className="flex-1 text-sm text-muted-foreground">
                    {t("design.detail.sent", { date: date(request.createdAt) })}
                  </span>
                  <Badge variant={DESIGN_STATUS_TONE[request.status]}>
                    {t(`design.status.${request.status}`)}
                  </Badge>
                </span>
                {request.declineReason && (
                  <p className="text-sm">
                    <span className="font-medium">{t("design.detail.reason")}: </span>
                    <bdi>{request.declineReason}</bdi>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
