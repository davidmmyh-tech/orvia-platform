import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { Button } from "../ui/button";

/** A page that could not load (for example the API is unreachable), with a way to try again. */
export function FullPageError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n<SharedKey>();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p role="alert">{message}</p>
      <Button onClick={onRetry}>{t("common.retry")}</Button>
    </div>
  );
}
