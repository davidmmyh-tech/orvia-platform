import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

/** The account's own settings: export, and delete. The admin only (the route and the API check). */
export function AccountSettingsPage({
  exportButton,
  deleteAccount,
}: {
  exportButton: ReactNode;
  deleteAccount: ReactNode;
}) {
  const { t } = useT();
  return (
    <section className="max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{t("account.settings.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("account.settings.description")}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-semibold">{t("account.export.title")}</h2>
          </CardTitle>
          <CardDescription>{t("account.export.description")}</CardDescription>
        </CardHeader>
        <CardContent>{exportButton}</CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-semibold">{t("account.danger.title")}</h2>
          </CardTitle>
          <CardDescription>{t("account.danger.description")}</CardDescription>
        </CardHeader>
        <CardContent>{deleteAccount}</CardContent>
      </Card>
    </section>
  );
}
