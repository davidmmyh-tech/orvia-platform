import { errorKeyOf } from "@orvistra/api-client/form";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent } from "@orvistra/ui/ui/card";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { DeletionSummary } from "../../shared/deletion-summary";
import { useCancelDeletion } from "./use-cancel-deletion";

/** A scheduled deletion: what goes and when, Export, and Cancel. UI only; see useCancelDeletion. */
export function DeletionPage({
  accountId,
  exportButton,
  onCanceled,
}: {
  accountId: string;
  exportButton: ReactNode;
  onCanceled: () => void;
}) {
  const { t, locale } = useT();
  const { deletion, cancel } = useCancelDeletion(accountId, onCanceled);

  if (deletion.isPending) return <PageLoader label={t("account.deletion.loading")} />;
  if (deletion.error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{t(errorKeyOf(deletion.error))}</AlertDescription>
      </Alert>
    );
  }
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(
    new Date(deletion.data.dueAt),
  );

  return (
    <section className="max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{t("account.deletion.title")}</h1>
        <p className="text-muted-foreground">{t("account.deletion.description", { date })}</p>
      </div>
      <Card>
        <CardContent className="space-y-6 pt-6">
          <DeletionSummary deletion={deletion.data} />
          {cancel.error != null && (
            <Alert variant="destructive">
              <AlertDescription>{t(errorKeyOf(cancel.error))}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-start gap-3">
            <Button loading={cancel.isPending} onClick={() => cancel.mutate()}>
              {t("account.deletion.cancel")}
            </Button>
            {exportButton}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
