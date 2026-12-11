import { Badge } from "@orvia/ui/ui/badge";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { RuleStatus } from "../../shared/monitoring.service";

type Props = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  /** The rule watching this value, when one does: a badge shows while it is above its limit. */
  state?: RuleStatus["state"];
};

/** One number with its label: a stat tile, not a chart. */
export function StatTile({ label, value, hint, state }: Props) {
  const { t } = useT();
  return (
    <div className="flex min-h-[7.5rem] flex-col gap-1 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {state === "pending" && <Badge variant="warn">{t("monitoring.tile.watch")}</Badge>}
        {state === "firing" && <Badge variant="bad">{t("monitoring.tile.alert")}</Badge>}
      </div>
      <span className="font-display text-3xl font-bold tabular-nums">{value}</span>
      {hint && <span className="text-[13px] text-muted-foreground">{hint}</span>}
    </div>
  );
}
