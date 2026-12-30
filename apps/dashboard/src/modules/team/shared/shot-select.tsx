import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { useT } from "@/lib/i18n";
import { VIDEO_SHOTS, type VideoShot } from "./video-shots";

const AUTO = "auto";

/** Picks how a scene of a video is filmed (videos.md, One-shot videos), each by its name with a line of what it is, or leaves it to the team (null). UI only. */
export function ShotSelect({ id, value, onChange, disabled = false }: { id: string; value: VideoShot | null; onChange: (next: VideoShot | null) => void; disabled?: boolean }) {
  const { t } = useT();
  const hint = t("team.shot.hint");
  return (
    <Field id={id} label={t("team.shot.label")} hint={hint}>
      <Select value={value ?? AUTO} disabled={disabled} onValueChange={(next) => onChange(next === AUTO ? null : (next as VideoShot))}>
        <SelectTrigger {...fieldAria(id, { hint })} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO}>{t("team.shot.auto")}</SelectItem>
          {VIDEO_SHOTS.map((shot) => (
            <SelectItem key={shot} value={shot}>
              {t(`team.shot.${shot}`)} <span className="text-muted-foreground">· {t(`team.shot.${shot}.about`)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
