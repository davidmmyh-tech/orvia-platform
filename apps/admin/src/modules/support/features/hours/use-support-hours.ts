import { type DayKey, dayProblem, type WeekDays } from "@orvistra/ui/lib/week-hours";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supportHoursQuery } from "../../shared/support-queries";
import { saveSupportHours } from "../../shared/support.service";

/**
 * Support's hours (support-chat.md): read, edited one day at a time (Cancel puts the day back), saved
 * as one; a day's problem is said on Done before anything is sent. The API checks again. No markup.
 */
export function useSupportHours() {
  const queryClient = useQueryClient();
  const hours = useQuery(supportHoursQuery);
  const [draft, setDraft] = useState<WeekDays | null>(null);
  const [editing, setEditing] = useState<{ day: DayKey; before: WeekDays[DayKey]; tried: boolean } | null>(null);
  const days = draft ?? (hours.data?.hours.days as WeekDays | undefined) ?? null;

  const save = useMutation({
    mutationFn: (week: WeekDays) => saveSupportHours({ days: week }),
    onSuccess: (saved) => {
      queryClient.setQueryData(supportHoursQuery.queryKey, saved);
      setDraft(null);
    },
  });

  const change = (day: DayKey, spans: WeekDays[DayKey]) => {
    if (days) setDraft({ ...days, [day]: spans });
    save.reset();
  };
  const edit = (day: DayKey) => days && setEditing({ day, before: days[day], tried: false });
  const cancel = () => {
    if (editing && days) setDraft({ ...days, [editing.day]: editing.before });
    setEditing(null);
  };
  const done = () => {
    if (!editing || !days) return;
    if (dayProblem(days[editing.day])) setEditing({ ...editing, tried: true });
    else setEditing(null);
  };

  return {
    hours,
    days,
    editing: editing?.day ?? null,
    problem: editing?.tried && days ? dayProblem(days[editing.day]) : null,
    changed: draft !== null,
    edit,
    change,
    cancel,
    done,
    save: () => days && save.mutate(days),
    saving: save.isPending,
    saved: save.isSuccess,
    saveError: save.error,
  };
}
