import { useT } from "@/lib/i18n";
import type { TaskWork } from "./task.service";

type DraftSound = NonNullable<NonNullable<TaskWork["draft"]>["sound"]>;

/**
 * The sound a video was made with, where it is reviewed (videos.md, Sound): its music and the mood
 * it was made in, its voiceover with the words it says. A part that was asked for and is not there
 * says why: no model makes it right now (never a failure of the video), or it could not be made
 * this time and the sound can be made again alone. UI only.
 */
export function DraftSoundFacts({ sound }: { sound: DraftSound }) {
  const { t } = useT();
  const problems = [sound.music === "unavailable" && t("team.sound.made.music.unavailable"), sound.music === "failed" && t("team.sound.made.music.failed"), sound.voice === "unavailable" && t("team.sound.made.voice.unavailable"), sound.voice === "failed" && t("team.sound.made.voice.failed")].filter((text): text is string => Boolean(text));
  return (
    <div className="space-y-1.5 text-[13px]">
      <p className="font-medium text-muted-foreground">{t("team.sound.made")}</p>
      <p>
        {[
          sound.music === "on" ? (sound.mood ? t("team.sound.made.music.mood", { mood: sound.mood }) : t("team.sound.view.music")) : t("team.sound.view.music.off"),
          sound.voice === "on" ? t("team.sound.view.voice", { language: t(`team.sound.language.${sound.language ?? "ar"}`) }) : t("team.sound.view.voice.off"),
        ].join(" · ")}
      </p>
      {sound.voice === "on" && sound.script && (
        <p>
          <span className="font-medium">{t("team.sound.made.script")}</span> <span dir="auto" className="whitespace-pre-line">{sound.script}</span>
        </p>
      )}
      {problems.map((problem) => (
        <p key={problem} role="status" className="font-semibold">
          {problem}
        </p>
      ))}
    </div>
  );
}
