import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { useT } from "@/lib/i18n";
import { POST_MIXES, type PostMix } from "./post-mixes";

const AUTO = "auto";

/** Picks the mix of a campaign's posts (posts-and-calendar.md, How posts are written), each by its name with a line of what it is, or leaves it to the team (null). UI only. */
export function MixSelect({ id, value, onChange, disabled = false }: { id: string; value: PostMix | null; onChange: (next: PostMix | null) => void; disabled?: boolean }) {
  const { t } = useT();
  const hint = t("team.mix.hint");
  return (
    <Field id={id} label={t("team.mix.label")} hint={hint}>
      <Select value={value ?? AUTO} disabled={disabled} onValueChange={(next) => onChange(next === AUTO ? null : (next as PostMix))}>
        <SelectTrigger {...fieldAria(id, { hint })} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO}>{t("team.mix.auto")}</SelectItem>
          {POST_MIXES.map((mix) => (
            <SelectItem key={mix} value={mix}>
              {t(`team.mix.${mix}`)} <span className="text-muted-foreground">· {t(`team.mix.${mix}.about`)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
