import { Badge } from "@orvistra/ui/ui/badge";

import { useApiHealth } from "./use-api-health";

const summaryText = {
  ok: "All services are up",
  down: "At least one service is down",
  unreachable: "The API cannot be reached",
} as const satisfies Record<string, string>;

const SERVICE_LABELS: Record<string, string> = { database: "Database", redis: "Redis" };

const serviceLabel = (name: string): string => SERVICE_LABELS[name] ?? name;

/** The API's readiness (database and Redis), from the public health check. */
export function ApiHealthCard() {
  const { data, isPending } = useApiHealth();

  return (
    <section
      aria-labelledby="api-health-title"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5"
    >
      <h2 id="api-health-title" className="text-base font-semibold">
        API services
      </h2>
      <p className="text-sm text-muted-foreground">
        {isPending || !data ? "Loading…" : summaryText[data.state]}
      </p>
      <ul className="space-y-2">
        {data?.services.map((service) => (
          <li key={service.name} className="flex items-center justify-between gap-4 text-sm">
            <span>{serviceLabel(service.name)}</span>
            <Badge variant={service.up ? "ok" : "bad"}>{service.up ? "Up" : "Down"}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
