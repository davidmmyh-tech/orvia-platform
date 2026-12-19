import { Field, fieldAria, type FormMessage, useFormMessage } from "@orvistra/ui/app/form-field";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { X } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { addWord } from "./brief.schema";

/** The brief's form controls. Rendering only: each takes its value and reports a change. */

type Option = { value: string; label: string };

/** One choice from a fixed list. */
export function ChoiceSelect({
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
          <SelectValue placeholder={t("brief.choose")} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Several choices from a fixed list, as a labelled group of checkboxes. Kept in the list's order. */
export function ChoiceGroup({
  id,
  legend,
  hint,
  error,
  options,
  value,
  onChange,
}: {
  id: string;
  legend: string;
  hint?: string;
  error?: FormMessage;
  options: Option[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const errorText = useFormMessage(error);
  const toggle = (picked: string, checked: boolean) =>
    onChange(
      options
        .map((option) => option.value)
        .filter((v) => (v === picked ? checked : value.includes(v))),
    );
  return (
    <fieldset
      aria-describedby={errorText ? `${id}-error` : hint ? `${id}-hint` : undefined}
      aria-invalid={errorText ? true : undefined}
    >
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-6">
        {options.map((option) => (
          <div key={option.value} className="flex min-h-11 items-center gap-2.5">
            <Checkbox
              id={`${id}-${option.value}`}
              checked={value.includes(option.value)}
              onCheckedChange={(checked) => toggle(option.value, checked === true)}
            />
            <Label htmlFor={`${id}-${option.value}`} className="text-[15px] font-normal">
              {option.label}
            </Label>
          </div>
        ))}
      </div>
      {hint && !errorText && (
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      )}
      {errorText && (
        <p id={`${id}-error`} className="text-[13px] font-semibold text-error">
          {errorText}
        </p>
      )}
    </fieldset>
  );
}

/** A short list of words or phrases: type one, add it, remove any. */
export function WordList({
  id,
  label,
  hint,
  value,
  onChange,
  max,
  maxLength,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string[];
  onChange: (value: string[]) => void;
  max: number;
  maxLength: number;
}) {
  const { t } = useT();
  const [word, setWord] = useState("");
  const full = value.length >= max;
  const add = () => {
    onChange(addWord(value, word, max));
    setWord("");
  };
  const text = hint ?? t("brief.words.hint", { max });
  return (
    <Field id={id} label={label} hint={text}>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={label}>
          {value.map((item) => (
            <li key={item}>
              <Badge variant="outline" className="gap-1 pe-1">
                <span dir="auto">{item}</span>
                <button
                  type="button"
                  className="grid size-6 place-items-center rounded-md hover:bg-subtle focus-visible:ring-4"
                  aria-label={t("brief.words.remove", { word: item })}
                  onClick={() => onChange(value.filter((other) => other !== item))}
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          {...fieldAria(id, { hint: text })}
          value={word}
          maxLength={maxLength}
          disabled={full}
          onChange={(event) => setWord(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Enter adds the word; it must not save the section.
            event.preventDefault();
            add();
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={full || !word.trim()}
          aria-label={t("brief.words.add.label", { list: label })}
          onClick={add}
        >
          {t("brief.words.add")}
        </Button>
      </div>
    </Field>
  );
}
