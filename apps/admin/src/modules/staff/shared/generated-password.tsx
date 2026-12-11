import { Alert, AlertDescription, AlertTitle } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { useState } from "react";
import { useT } from "@/lib/i18n";

/** A password the API generated. It exists only in this view: once closed, it cannot be shown again. */
export function GeneratedPassword({ password }: { password: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);

  return (
    <Alert>
      <AlertTitle>{t("staff.generated.label")}</AlertTitle>
      <AlertDescription className="space-y-3">
        <div className="flex items-center gap-2">
          <code
            dir="ltr"
            className="rounded bg-muted px-2 py-1 font-mono text-base"
            data-testid="generated-password"
          >
            {password}
          </code>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(password);
              setCopied(true);
            }}
          >
            {copied ? t("staff.generated.copied") : t("staff.generated.copy")}
          </Button>
        </div>
        <p>{t("staff.generated.hint")}</p>
      </AlertDescription>
    </Alert>
  );
}
