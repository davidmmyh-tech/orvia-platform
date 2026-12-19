import { errorKeyOf } from "@orvistra/api-client/form";
import { formatFileSize } from "@orvistra/ui/lib/file-rules";
import { Button } from "@orvistra/ui/ui/button";
import { Download } from "lucide-react";
import { useT } from "@/lib/i18n";
import { exportFileUrl } from "./account.service";
import { useAccountExport } from "./use-export-account";

/**
 * Export data, on the account settings and deletion pages. The export is prepared in the
 * background: the button asks for it, the page says so while it waits, then offers the download
 * until it expires. UI only; see useAccountExport.
 */
export function ExportButton({ accountId }: { accountId: string }) {
  const { t, locale } = useT();
  const { current, preparing, request, requesting, error } = useAccountExport(accountId);
  const ready = current?.status === "ready";
  return (
    <div className="space-y-3">
      {preparing && (
        <p role="status" className="text-sm font-semibold">
          {t("account.export.preparing")}
        </p>
      )}
      {ready && current.expiresAt && (
        <div className="space-y-2">
          <p role="status" className="text-sm">
            {t("account.export.ready", {
              date: new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(current.expiresAt)),
            })}
          </p>
          <Button asChild>
            <a href={exportFileUrl(accountId, current.id)}>
              <Download aria-hidden />
              {t("account.export.download", { size: formatFileSize(current.sizeBytes ?? 0, locale) })}
            </a>
          </Button>
        </div>
      )}
      {current?.status === "failed" && (
        <p role="alert" className="text-sm font-semibold text-error">
          {t("account.export.failed")}
        </p>
      )}
      {!preparing && (
        <Button variant="outline" loading={requesting} onClick={request}>
          {!ready && <Download aria-hidden />}
          {t(ready ? "account.export.again" : "account.export.button")}
        </Button>
      )}
      {error != null && (
        <p role="alert" className="text-sm font-semibold text-error">
          {t(errorKeyOf(error))}
        </p>
      )}
    </div>
  );
}
