import { ApiError } from "@orvistra/api-client";
import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

/**
 * A catalog page that could not be read. A store with no address yet is not a failure: it says
 * what to do first, with the way to the website page. Anything else says what happened and offers
 * to try again. UI only.
 */
export function LoadFailed({ error, what, retry, websiteLink }: { error: unknown; what: string; retry: () => void; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  if (error instanceof ApiError && error.errorCode === "store_not_set_up")
    return (
      <Alert>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span>{t("catalog.notSetUp")}</span>
          {websiteLink?.(t("catalog.notSetUp.link"))}
        </AlertDescription>
      </Alert>
    );
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-wrap items-center gap-3">
        <span>
          {what} {t(errorKeyOf(error))}
        </span>
        <Button variant="outline" size="sm" onClick={retry}>
          {t("common.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
