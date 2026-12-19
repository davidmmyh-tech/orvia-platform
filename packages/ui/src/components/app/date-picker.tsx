import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { CalendarIcon, XIcon } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { ar, enUS } from "react-day-picker/locale";
import { parseDateValue, toDateValue } from "../../lib/date-value";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Calendar } from "../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

type DatePickerProps = {
  /** `YYYY-MM-DD`, or "" for none. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  /** Earliest and latest day that can be picked, `YYYY-MM-DD`. */
  min?: string;
  max?: string;
  /** Shows a button that empties the field. */
  clearable?: boolean;
  disabled?: boolean;
} & Pick<ComponentProps<"button">, "id" | "aria-invalid" | "aria-describedby" | "name">;

/**
 * A day, picked from a calendar in the reader's language and direction. Never `<input type="date">`.
 * With React Hook Form, use it through `<Controller>`; wrap it in `<Field>` for the label and error.
 */
export function DatePicker({
  value,
  onChange,
  onBlur,
  placeholder,
  min,
  max,
  clearable,
  disabled,
  ...trigger
}: DatePickerProps) {
  const { t, locale, dir } = useI18n<SharedKey>();
  const [open, setOpen] = useState(false);
  const selected = parseDateValue(value);
  const [from, to] = [parseDateValue(min), parseDateValue(max)];
  const label = selected
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(selected)
    : (placeholder ?? t("ui.datePicker.placeholder"));

  return (
    <div className="flex items-center gap-1">
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) onBlur?.();
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              "w-full justify-start gap-2 font-normal",
              !selected && "text-muted-foreground",
            )}
            {...trigger}
          >
            <CalendarIcon className="size-4" aria-hidden />
            {label}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            dir={dir}
            locale={locale === "ar" ? ar : enUS}
            selected={selected}
            defaultMonth={selected ?? from}
            startMonth={from}
            endMonth={to}
            disabled={[...(from ? [{ before: from }] : []), ...(to ? [{ after: to }] : [])]}
            onSelect={(day) => {
              onChange(day ? toDateValue(day) : "");
              setOpen(false);
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>
      {clearable && selected && !disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("ui.datePicker.clear")}
          onClick={() => onChange("")}
        >
          <XIcon className="size-4" aria-hidden />
        </Button>
      )}
    </div>
  );
}
