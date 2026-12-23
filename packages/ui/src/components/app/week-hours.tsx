import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { Trash2 } from "lucide-react";
import { type DayKey, type DayProblem, DEFAULT_SPAN, nextSpan, type Span, SPANS_PER_DAY, spansText, WEEK, weekdayName, type WeekDays } from "../../lib/week-hours";
import { Button } from "../ui/button";
import { Field, fieldAria } from "./form-field";
import { TimePicker } from "./time-picker";

/**
 * Hours per weekday as a list of summary rows, one day open at a time with Done and Cancel (the
 * frontend skill's rule for lists in a form): a store's chat hours in the dashboard, support's
 * hours in the admin. Controlled: the app holds the week and which day is open, and saves it.
 */
export function WeekHours({
  days,
  editing,
  problem,
  canEdit,
  disabled,
  noneLabel,
  onEdit,
  onChange,
  onDone,
  onCancel,
}: {
  days: WeekDays;
  /** The day open for editing, or null. */
  editing: DayKey | null;
  /** The open day's problem, shown under it once Done was pressed. */
  problem: DayProblem | null;
  canEdit: boolean;
  /** While the whole week is being saved. */
  disabled?: boolean;
  /** What a day with no hours says; "Closed" by default. */
  noneLabel?: string;
  onEdit: (day: DayKey) => void;
  onChange: (day: DayKey, spans: Span[]) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t, locale } = useI18n<SharedKey>();
  return (
    <ul className="divide-y rounded-xl border">
      {WEEK.map((day) => (
        <li key={day} className="px-4 py-3">
          {editing === day ? (
            <DayEditor day={day} spans={days[day]} problem={problem} onChange={(spans) => onChange(day, spans)} onDone={onDone} onCancel={onCancel} />
          ) : (
            <div className="flex min-h-9 items-center justify-between gap-3">
              <span className="font-medium">{weekdayName(day, locale)}</span>
              <span className="flex items-center gap-3">
                <span className="text-muted-foreground tabular-nums" dir="ltr">
                  {spansText(days[day]) ?? noneLabel ?? t("ui.hours.none")}
                </span>
                {canEdit && (
                  <Button type="button" variant="ghost" size="sm" disabled={editing !== null || disabled} onClick={() => onEdit(day)} aria-label={t("ui.hours.editDay", { day: weekdayName(day, locale) })}>
                    {t("ui.hours.edit")}
                  </Button>
                )}
              </span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** One day's spans, open for editing: up to two, each a start and an end. */
function DayEditor({ day, spans, problem, onChange, onDone, onCancel }: { day: DayKey; spans: Span[]; problem: DayProblem | null; onChange: (spans: Span[]) => void; onDone: () => void; onCancel: () => void }) {
  const { t, locale } = useI18n<SharedKey>();
  const set = (index: number, part: keyof Span) => (value: string) => onChange(spans.map((span, at) => (at === index ? { ...span, [part]: value } : span)));
  const errorId = `hours-day-${day}-error`;
  const error = problem ? { message: `ui.hours.error.${problem}` } : undefined;

  return (
    <div className="space-y-3">
      <p className="font-medium">{weekdayName(day, locale)}</p>
      {spans.map((span, index) => (
        <div key={index} className="flex flex-wrap items-end gap-3">
          <Field id={`hours-${day}-${String(index)}-from`} label={t("ui.hours.from")}>
            <TimePicker value={span.from} onChange={set(index, "from")} {...fieldAria(`hours-${day}-${String(index)}-from`, { error })} aria-describedby={problem ? errorId : undefined} />
          </Field>
          <Field id={`hours-${day}-${String(index)}-to`} label={t("ui.hours.to")}>
            <TimePicker value={span.to} onChange={set(index, "to")} {...fieldAria(`hours-${day}-${String(index)}-to`, { error })} aria-describedby={problem ? errorId : undefined} />
          </Field>
          <Button type="button" variant="ghost" size="icon" aria-label={t("ui.hours.removeSpan")} onClick={() => onChange(spans.filter((_, at) => at !== index))}>
            <Trash2 aria-hidden />
          </Button>
        </div>
      ))}
      {spans.length < SPANS_PER_DAY && (
        <Button type="button" variant="outline" size="sm" onClick={() => onChange(spans.length === 0 ? [DEFAULT_SPAN] : [...spans, nextSpan(spans[0]!)])}>
          {t(spans.length === 0 ? "ui.hours.add" : "ui.hours.addSpan")}
        </Button>
      )}
      {problem && (
        <p id={errorId} role="alert" className="text-[13px] font-semibold text-error">
          {t(`ui.hours.error.${problem}`)}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={onDone}>
          {t("ui.hours.done")}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t("ui.hours.cancel")}
        </Button>
      </div>
    </div>
  );
}
