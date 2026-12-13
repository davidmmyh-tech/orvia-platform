import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

type Props = {
  label: string;
  value: ReactNode;
  /** A line under the value: what it is out of, a note, when it changes. */
  hint?: ReactNode;
  /** Beside the label: a state worth noticing (a monitoring rule above its limit). */
  badge?: ReactNode;
  className?: string;
};

/**
 * One number with its label, the KPI card of design/AdminDashboard.dc.html and
 * UserDashboard.dc.html. Every stat number in the apps uses it, for one look everywhere. A group
 * named by its label, so the value is read with it.
 */
export function StatCard({ label, value, hint, badge, className }: Props) {
  return (
    <div role="group" aria-label={label} className={cn("flex h-full flex-col gap-2 rounded-2xl border border-border bg-card p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
        {badge}
      </div>
      <span className="font-display text-[28px] font-bold leading-tight tracking-[-0.02em] tabular-nums">{value}</span>
      {hint && <div className="space-y-0.5 text-[13px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
