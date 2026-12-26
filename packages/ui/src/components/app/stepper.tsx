"use client";

import { Minus, Plus } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { cn } from "../../lib/utils";

type StepperProps = {
  /** The number's id: its `<Label htmlFor>` names it. */
  id: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
  /** How much one press adds. Over 1 the number is an amount (credits): typing is read when it is finished, to the nearest step. */
  step?: number;
  /** What the two buttons say to a screen reader, in the page's language. Props, so a page with no app catalog (the landing) can use it. */
  less: string;
  more: string;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
};

const BUTTON =
  "flex size-11 shrink-0 items-center justify-center outline-none transition-colors hover:bg-subtle focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-focus aria-disabled:cursor-default aria-disabled:text-disabled-foreground aria-disabled:hover:bg-transparent [&_svg]:size-4";

/** Digits typed in either keyboard, as a number; nothing typed is null. */
const typed = (text: string): number | null => {
  const digits = text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "");
  return digits ? Number(digits) : null;
};

/**
 * A small whole number, one step at a time: less, the number, more. It can also be typed, or moved
 * with the up and down keys. It never leaves `min` to `max`; at an end the button stays focusable
 * and does nothing, so the keyboard keeps its place.
 */
export function Stepper({ id, value, onChange, min = 0, max, step = 1, less, more, disabled = false, className, ...aria }: StepperProps) {
  // An amount half typed ("5" of "500") is kept as it is until the person is done with it.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value.toLocaleString("en-US");
  const set = (next: number) => {
    const kept = Math.min(max, Math.max(min, next));
    if (!disabled && kept !== value) onChange(kept);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && draft !== null) return finish();
    const by = event.key === "ArrowUp" ? step : event.key === "ArrowDown" ? -step : 0;
    if (!by) return;
    event.preventDefault();
    setDraft(null);
    set(value + by);
  };
  const finish = () => {
    if (draft === null) return;
    setDraft(null);
    set(Math.round((typed(draft) ?? min) / step) * step);
  };
  return (
    <div
      data-slot="stepper"
      className={cn(
        "inline-flex h-11 w-fit shrink-0 items-stretch overflow-hidden rounded-lg border border-border bg-card",
        disabled && "border-transparent bg-disabled text-disabled-foreground",
        className,
      )}
    >
      <button type="button" aria-label={less} aria-controls={id} aria-disabled={disabled || value <= min} onClick={() => set(value - step)} className={BUTTON}>
        <Minus aria-hidden="true" />
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        role="spinbutton"
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        disabled={disabled}
        value={draft ?? shown}
        onChange={(event) => (step === 1 ? set(typed(event.target.value) ?? min) : setDraft(event.target.value))}
        onBlur={finish}
        onFocus={(event) => event.target.select()}
        onKeyDown={onKeyDown}
        className={cn("border-x border-border bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-focus", step === 1 ? "w-12" : "w-20")}
        {...aria}
      />
      <button type="button" aria-label={more} aria-controls={id} aria-disabled={disabled || value >= max} onClick={() => set(value + step)} className={BUTTON}>
        <Plus aria-hidden="true" />
      </button>
      {/* A press of a button changes a number the reader is not on: say it. */}
      <output htmlFor={id} className="sr-only">
        {shown}
      </output>
    </div>
  );
}
