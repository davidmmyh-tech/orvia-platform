import { Field, fieldAria, type FormMessage } from "@orvistra/ui/app/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import type { CSSProperties } from "react";
import { useT } from "@/lib/i18n";

/** `style` shows an option as itself: a font's name in that font. */
type Option = { value: string; label: string; style?: CSSProperties };

/** One choice from a list. */
export function Choice({
  id,
  label,
  hint,
  error,
  options,
  value,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: FormMessage;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  const { t } = useT();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full" onBlur={onBlur} {...fieldAria(id, { hint, error })}>
          <SelectValue placeholder={t("brand.choose")} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} style={option.style}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
