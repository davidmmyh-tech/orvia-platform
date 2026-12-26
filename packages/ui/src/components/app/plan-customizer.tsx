import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Label } from "../ui/label";
import { Stepper } from "./stepper";

/** One thing that can be added to a plan, every text ready in the page's language. */
export type PlanItem = {
  id: string;
  label: string;
  /** What one more costs: "199 a month each". */
  price: string;
  /** What is chosen, as the person gets it: "+500 credits a month". Null: nothing yet. */
  chosen?: string | null;
  /** When it counts, and what is already there. */
  note?: string | null;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
  /** How much one press adds, when the number is an amount and not a count (credits). */
  step?: number;
  disabled?: boolean;
};

/** One payment: what is in it, then its total. */
export type PlanPayment = {
  id: string;
  title: string;
  lines: { id: string; label: ReactNode; amount: string }[];
  /** Left out where it is the only payment: the customizer's own total, always in view, says it. */
  total?: { label: string; amount: string };
  /** In place of the lines and total: nothing is paid. */
  empty?: string;
};

type Words = {
  /** What a stepper's two buttons say to a screen reader. */
  less: string;
  more: string;
};

/** The things that can be added, a row each: its name and price, what is chosen, and the number. */
export function PlanItems({ items, less, more }: { items: PlanItem[] } & Words) {
  return (
    <ul className="divide-y rounded-2xl border border-border bg-card">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5">
          <div className="min-w-0 flex-1 basis-52 space-y-1">
            <Label htmlFor={item.id} className="text-base font-semibold">
              {item.label}
            </Label>
            <div id={`${item.id}-hint`} className="space-y-1 text-[13px] text-muted-foreground">
              <p>{item.price}</p>
              {item.note && <p>{item.note}</p>}
            </div>
            {item.chosen && (
              <p id={`${item.id}-chosen`} className="text-sm font-semibold text-brand-text">
                {item.chosen}
              </p>
            )}
          </div>
          <Stepper
            id={item.id}
            value={item.value}
            onChange={item.onChange}
            min={item.min}
            max={item.max}
            step={item.step}
            less={less}
            more={more}
            disabled={item.disabled}
            aria-describedby={cn(`${item.id}-hint`, item.chosen && `${item.id}-chosen`)}
          />
        </li>
      ))}
    </ul>
  );
}

/** The payments a choice comes to, one after another: today's apart from the next one. */
export function PlanPayments({ payments, busy = false }: { payments: PlanPayment[]; busy?: boolean }) {
  return (
    <div aria-busy={busy || undefined} className={cn("space-y-5 transition-opacity", busy && "opacity-60")}>
      {payments.map(({ id, title, lines, total, empty }) => (
        <section key={id} aria-labelledby={`payment-${id}`} className="space-y-2">
          <h3 id={`payment-${id}`} className="font-semibold">
            {title}
          </h3>
          {empty ? (
            <p className="text-sm text-muted-foreground">{empty}</p>
          ) : (
            <dl className="space-y-1.5 text-sm">
              {lines.map((line) => (
                <div key={line.id} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{line.label}</dt>
                  <dd className="shrink-0 tabular-nums">{line.amount}</dd>
                </div>
              ))}
              {total && (
                <div className="flex justify-between gap-3 border-t pt-2 text-base font-semibold">
                  <dt>{total.label}</dt>
                  <dd className="shrink-0 tabular-nums">{total.amount}</dd>
                </div>
              )}
            </dl>
          )}
        </section>
      ))}
    </div>
  );
}

/** Another package that gives at least the same for less: what it is, what is more, and the way to it. */
export function PlanDeal({ title, gains, action }: { title: string; gains: { id: string; text: string }[]; action: ReactNode }) {
  return (
    <div role="status" className="space-y-3 rounded-xl border border-border bg-subtle p-4 text-sm">
      <p className="font-semibold">{title}</p>
      {gains.length > 0 && (
        <ul className="list-disc space-y-1 ps-5 text-muted-foreground">
          {gains.map((gain) => (
            <li key={gain.id}>{gain.text}</li>
          ))}
        </ul>
      )}
      {action}
    </div>
  );
}

/**
 * Customising a plan, the same screen on the landing and in the dashboard: the choices, beside them
 * a summary that stays in view, and the total with the button. On a phone the total and the button
 * stay at the bottom of the window while the choices scroll. It draws what it is handed and works
 * nothing out: every amount and every text is the app's, as the API answered it.
 */
export function PlanCustomizer({
  children,
  summaryTitle,
  summary,
  total,
  action,
}: {
  children: ReactNode;
  summaryTitle: string;
  summary: ReactNode;
  /** What the button is about, always in view: its label, the amount, and a line under it. */
  total: { label: string; amount: string; note?: string | null; busy?: boolean };
  action: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8">
      <div className="min-w-0 space-y-6">{children}</div>
      <div className="contents lg:sticky lg:top-20 lg:block lg:rounded-2xl lg:border lg:border-border lg:bg-card">
        <section aria-label={summaryTitle} className="space-y-5 rounded-2xl border border-border bg-card p-5 lg:border-0 lg:pb-0">
          <h2 className="font-display text-lg font-semibold">{summaryTitle}</h2>
          {summary}
        </section>
        <div className="sticky bottom-0 z-20 -mx-6 space-y-3 border-t border-border bg-card px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:mt-5 lg:rounded-b-2xl lg:p-5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold">{total.label}</span>
            <output aria-busy={total.busy || undefined} className={cn("font-display text-xl font-bold tabular-nums transition-opacity", total.busy && "opacity-60")}>
              {total.amount}
            </output>
          </div>
          {total.note && <p className="text-[13px] text-muted-foreground">{total.note}</p>}
          {action}
        </div>
      </div>
    </div>
  );
}
