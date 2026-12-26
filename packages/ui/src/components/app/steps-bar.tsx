import { Check } from "lucide-react";
import { cn } from "../../lib/utils";

type Props = {
  /** What the steps lead to, for a screen reader. */
  label: string;
  steps: readonly string[];
  /** The step the person is on, counted from 0. Those before it are done. */
  current: number;
  /** Said after a finished step's name to a screen reader. */
  done: string;
  className?: string;
};

/** Where the person is in a short flow over several pages: "Plan, Account, Pay". Shows, never navigates. */
export function StepsBar({ label, steps, current, done, className }: Props) {
  return (
    <ol aria-label={label} className={cn("flex items-center gap-2 text-sm", className)}>
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? "step" : undefined} className={cn("flex items-center gap-2", index > 0 && "flex-1")}>
          {index > 0 && <span aria-hidden="true" className={cn("h-px min-w-4 flex-1", index <= current ? "bg-primary" : "bg-border")} />}
          <span
            aria-hidden="true"
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-full border text-[13px] font-semibold tabular-nums",
              index <= current ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground",
            )}
          >
            {index < current ? <Check className="size-3.5" /> : index + 1}
          </span>
          <span className={index === current ? "font-semibold" : "text-muted-foreground"}>{step}</span>
          {index < current && <span className="sr-only">{done}</span>}
        </li>
      ))}
    </ol>
  );
}
