import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { Check, ChevronDown, Search } from "lucide-react";
import { type ComponentProps, type KeyboardEvent, useId, useMemo, useRef, useState } from "react";
import { countryOptions, filterCountries } from "../../lib/countries";
import { fieldClasses } from "../../lib/field-classes";
import { cn } from "../../lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

type CountryPickerProps = {
  /** An ISO 3166-1 alpha-2 code, `""` for none. */
  value: string;
  onChange: (code: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
} & Pick<ComponentProps<"button">, "id" | "aria-invalid" | "aria-describedby">;

/**
 * A country, picked by typing part of its name (in the page's language, accents ignored) or its
 * code. Use it inside a Field, with fieldAria() spread on it, like a select.
 */
export function CountryPicker({ value, onChange, placeholder, disabled, className, ...aria }: CountryPickerProps) {
  const { t, locale } = useI18n<SharedKey>();
  const countries = useMemo(() => countryOptions(locale), [locale]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  const matches = useMemo(() => filterCountries(countries, query), [countries, query]);
  const selected = countries.find((country) => country.code === value);

  function openChange(next: boolean) {
    setOpen(next);
    setQuery("");
    // Open on the chosen country, so the list starts where the person already is.
    setActive(next ? Math.max(0, countries.findIndex((country) => country.code === value)) : 0);
  }

  function choose(code: string) {
    onChange(code);
    openChange(false);
  }

  function moveTo(index: number) {
    const next = Math.min(Math.max(index, 0), matches.length - 1);
    setActive(next);
    listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") moveTo(active + 1);
    else if (event.key === "ArrowUp") moveTo(active - 1);
    else if (event.key === "Home") moveTo(0);
    else if (event.key === "End") moveTo(matches.length - 1);
    else if (event.key === "Enter" && matches[active]) choose(matches[active].code);
    else return;
    event.preventDefault();
  }

  return (
    <Popover open={open} onOpenChange={openChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          disabled={disabled}
          {...aria}
          className={cn(fieldClasses, "flex h-11 w-full items-center justify-between gap-2 text-start", className)}
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected?.name ?? placeholder ?? t("ui.countryPicker.placeholder")}
          </span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <div className="relative border-b border-border">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
          />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={matches[active] ? `${listId}-${matches[active].code}` : undefined}
            aria-label={t("ui.countryPicker.search")}
            placeholder={t("ui.countryPicker.search")}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
              listRef.current?.scrollTo({ top: 0 });
            }}
            onKeyDown={onKeyDown}
            className="h-11 w-full bg-transparent ps-9 pe-3 text-[15px] outline-none placeholder:text-muted-foreground"
          />
        </div>
        {matches.length === 0 ? (
          <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">
            {t("ui.countryPicker.empty")}
          </p>
        ) : (
          <ul ref={listRef} id={listId} role="listbox" className="max-h-64 overflow-y-auto p-1">
            {matches.map((country, index) => (
              <li
                key={country.code}
                id={`${listId}-${country.code}`}
                role="option"
                aria-selected={country.code === value}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(country.code)}
                className={cn(
                  "flex min-h-9 cursor-default items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm",
                  index === active && "bg-subtle",
                )}
              >
                <span className="truncate">{country.name}</span>
                {country.code === value && <Check aria-hidden="true" className="size-4 shrink-0 text-brand-text" />}
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
