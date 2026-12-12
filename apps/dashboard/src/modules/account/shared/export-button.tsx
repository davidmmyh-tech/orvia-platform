import { errorKeyOf } from "@orvia/api-client/form";
import { Button } from "@orvia/ui/ui/button";
import { Download } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useExportAccount } from "./use-export-account";

/** Export data, on the account settings and deletion pages. */
export function ExportButton({ accountId }: { accountId: string }) {
  const { t } = useT();
  const exporter = useExportAccount(accountId);
  return (
    <div className="space-y-2">
      <Button variant="outline" loading={exporter.isPending} onClick={() => exporter.mutate()}>
        <Download aria-hidden />
        {exporter.isPending ? t("account.export.exporting") : t("account.export.button")}
      </Button>
      {exporter.error != null && (
        <p role="alert" className="text-sm font-semibold text-error">
          {t(errorKeyOf(exporter.error))}
        </p>
      )}
    </div>
  );
}
