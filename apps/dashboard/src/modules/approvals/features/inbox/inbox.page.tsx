import { Card, CardContent, CardHeader, CardTitle } from "@orvia/ui/ui/card";
import { useT } from "@/lib/i18n";

/** Example feature. The inbox reads approvals from the API once that module exists. */
export function InboxPage() {
  const { t } = useT();
  return (
    <section className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">{t("approvals.inbox.title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle className="sr-only">{t("approvals.inbox.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-start">{t("approvals.inbox.empty")}</p>
        </CardContent>
      </Card>
    </section>
  );
}
