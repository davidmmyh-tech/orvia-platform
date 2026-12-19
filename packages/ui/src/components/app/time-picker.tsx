import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import type { ComponentProps } from "react";
import { isTimeValue } from "../../lib/date-value";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

type TimePickerProps = {
  /** `HH:mm` (24-hour), or "" for none. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Minutes between choices: 5 gives :00, :05, ... Default 15. */
  step?: number;
  disabled?: boolean;
} & Pick<ComponentProps<"button">, "id" | "aria-invalid" | "aria-describedby">;

/**
 * A time of day, picked from the day's slots in the reader's format (12- or 24-hour, Arabic digits).
 * Never `<input type="time">`. With React Hook Form, use it through `<Controller>`.
 */
export function TimePicker({
  value,
  onChange,
  onBlur,
  step = 15,
  disabled,
  ...trigger
}: TimePickerProps) {
  const { t, locale } = useI18n<SharedKey>();
  const format = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  const slots: string[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += step) {
    slots.push(
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`,
    );
  }
  // A saved time off the step (09:07) stays choosable.
  if (isTimeValue(value) && !slots.includes(value)) slots.push(value);
  slots.sort();
  const labelOf = (slot: string) =>
    format.format(new Date(2000, 0, 1, Number(slot.slice(0, 2)), Number(slot.slice(3))));

  return (
    <Select
      value={isTimeValue(value) ? value : ""}
      onValueChange={onChange}
      disabled={disabled}
      onOpenChange={(open) => !open && onBlur?.()}
    >
      <SelectTrigger className="w-full" {...trigger}>
        <SelectValue placeholder={t("ui.timePicker.placeholder")} />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {slots.map((slot) => (
          <SelectItem key={slot} value={slot}>
            {labelOf(slot)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
