import { Badge } from "@orvia/ui/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@orvia/ui/ui/card";
import { type MessageKey, useT } from "@/lib/i18n";
import { useApiHealth } from "./use-api-health";

const summaryKey = {
  ok: "monitoring.apiHealth.ok",
  down: "monitoring.apiHealth.down",
  unreachable: "monitoring.apiHealth.unreachable",
} as const satisfies Record<string, MessageKey>;

function serviceLabel(name: string, t: (key: MessageKey) => string): string {
  const key = `monitoring.apiHealth.service.${name}`;
  return key === "monitoring.apiHealth.service.database" ||
    key === "monitoring.apiHealth.service.redis"
    ? t(key)
    : name;
}

/** Example feature: the API's readiness, read through the generated client. */
export function ApiHealthPage() {
  const { t } = useT();
  const { data, isPending } = useApiHealth();

  return (
    <section className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">{t("monitoring.apiHealth.title")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>
            {isPending || !data ? t("common.loading") : t(summaryKey[data.state])}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {data?.services.map((service) => (
              <li key={service.name} className="flex items-center justify-between gap-4">
                <span>{serviceLabel(service.name, t)}</span>
                <Badge variant={service.up ? "secondary" : "destructive"}>
                  {t(service.up ? "monitoring.status.up" : "monitoring.status.down")}
                </Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
