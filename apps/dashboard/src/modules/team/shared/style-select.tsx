import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { useT } from "@/lib/i18n";
import { CAMPAIGN_STYLES, type CampaignStyle } from "./campaign-styles";

/** Picks a campaign's look (plan-and-tasks.md, The look), each by its name with a line of what it is. UI only. */
export function StyleSelect({ id, value, onChange, disabled = false }: { id: string; value: CampaignStyle | null; onChange: (next: CampaignStyle) => void; disabled?: boolean }) {
  const { t } = useT();
  const hint = t("team.style.hint");
  return (
    <Field id={id} label={t("team.style.label")} hint={hint}>
      <Select value={value ?? ""} disabled={disabled} onValueChange={(next) => onChange(next as CampaignStyle)}>
        <SelectTrigger {...fieldAria(id, { hint })} className="w-full">
          <SelectValue placeholder={t("team.style.pick")} />
        </SelectTrigger>
        <SelectContent>
          {CAMPAIGN_STYLES.map((style) => (
            <SelectItem key={style} value={style}>
              {t(`team.style.${style}`)} <span className="text-muted-foreground">· {t(`team.style.${style}.about`)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
