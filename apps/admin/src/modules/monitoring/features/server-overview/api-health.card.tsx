import { Badge } from "@orvia/ui/ui/badge";
import { type MessageKey, useT } from "@/lib/i18n";
import { useApiHealth } from "./use-api-health";

const summaryKey = {
  ok: "monitoring.apiHealth.ok",
  down: "monitoring.apiHealth.down",
  unreachable: "monitoring.apiHealth.unreachable",
} as const satisfies Record<string, MessageKey>;

function serviceLabel(name: string, t: (key: MessageKey) => string): string {
  const key = `monitoring.apiHealth.service.${name}`;
  return key === "monitoring.apiHealth.service.database" || key === "monitoring.apiHealth.service.redis" ? t(key) : name;
}

/** The API's readiness (database and Redis), from the public health check. */
export function ApiHealthCard() {
  const { t } = useT();
  const { data, isPending } = useApiHealth();

  return (
    <section aria-labelledby="api-health-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
      <h2 id="api-health-title" className="text-base font-semibold">
        {t("monitoring.apiHealth.title")}
      </h2>
      <p className="text-sm text-muted-foreground">{isPending || !data ? t("common.loading") : t(summaryKey[data.state])}</p>
      <ul className="space-y-2">
        {data?.services.map((service) => (
          <li key={service.name} className="flex items-center justify-between gap-4 text-sm">
            <span>{serviceLabel(service.name, t)}</span>
            <Badge variant={service.up ? "ok" : "bad"}>{t(service.up ? "monitoring.status.up" : "monitoring.status.down")}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
