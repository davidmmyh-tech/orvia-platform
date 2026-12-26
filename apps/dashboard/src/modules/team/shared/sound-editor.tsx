import { RadioGroup, RadioGroupItem } from "@orvistra/ui/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Input } from "@orvistra/ui/ui/input";
import { Switch } from "@orvistra/ui/ui/switch";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useId } from "react";
import { useT } from "@/lib/i18n";
import { MUSIC_MOOD_MAX, scriptMaxOf, type VideoOptions, type VideoSound, VOICE_LANGUAGES, type VoiceLanguage } from "./brief";

/** The choice that leaves the voice to the team: the first one offered for the language. */
const ANY_VOICE = "any";

interface SoundEditorProps {
  value: VideoSound;
  onChange: (next: VideoSound) => void;
  /** What can be made now. Left out while it is not known: every choice is offered, and the API checks. */
  options?: VideoOptions["sound"];
  /** How long the video will be, for how long a script may be. Null while it is not known. */
  seconds: number | null;
  disabled?: boolean;
}

/**
 * A video's sound, edited (videos.md, Sound): light music, on unless switched off, with its mood
 * in a line; and a voiceover, off unless switched on, with its language, its voice and its script.
 * What is left empty the Videographer decides: the mood, and the script, written to the video's
 * length. A script the person writes is spoken exactly as written. With no music model the video
 * is made without music, and this says so; with no speech model a voiceover is not offered. The
 * same editor wherever a storyboard is edited, and where a made video's sound is changed.
 * Controlled; UI only.
 */
export function SoundEditor({ value, onChange, options, seconds, disabled = false }: SoundEditorProps) {
  const { t, locale } = useT();
  const id = useId();
  const { music, voice } = value;
  const language = voice.language ?? "ar";
  const offered = options?.voice;
  /** The languages a voice can speak now; both while that is not known. */
  const languages: readonly VoiceLanguage[] = offered ? VOICE_LANGUAGES.filter((each) => offered.languages.includes(each)) : VOICE_LANGUAGES;
  const voices = (offered?.voices ?? []).filter((each) => each.languages.includes(language));
  const noVoice = offered !== undefined && !offered.available;
  const scriptMax = offered ? scriptMaxOf(seconds, offered) : undefined;
  const script = voice.script ?? "";
  const tooLong = scriptMax !== undefined && script.length > scriptMax;
  const setMusic = (next: Partial<VideoSound["music"]>) => onChange({ ...value, music: { ...music, ...next } });
  const setVoice = (next: Partial<VideoSound["voice"]>) => onChange({ ...value, voice: { ...voice, ...next } });

  return (
    <section className="space-y-3" aria-labelledby={`${id}-sound`}>
      <h4 id={`${id}-sound`} className="text-sm font-medium">
        {t("team.sound.title")}
      </h4>

      <div className="flex items-start gap-3">
        <Switch id={`${id}-music`} checked={music.on} disabled={disabled} aria-describedby={`${id}-music-hint`} onCheckedChange={(on) => setMusic({ on })} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor={`${id}-music`} className="text-sm font-medium">
            {t("team.sound.music")}
          </label>
          <p id={`${id}-music-hint`} className="text-[13px] text-muted-foreground">
            {t("team.sound.music.hint")}
          </p>
          {music.on && options && !options.music.available && (
            <p role="status" className="text-[13px] font-semibold">
              {t("team.sound.music.unavailable")}
            </p>
          )}
          {music.on && (
            <div className="space-y-1.5">
              <label htmlFor={`${id}-mood`} className="text-[13px] font-medium">
                {t("team.sound.mood")}
              </label>
              <Input id={`${id}-mood`} dir="auto" maxLength={options?.music.moodMax ?? MUSIC_MOOD_MAX} disabled={disabled} aria-describedby={`${id}-mood-hint`} placeholder={t("team.sound.mood.placeholder")} value={music.mood ?? ""} onChange={(event) => setMusic({ mood: event.target.value })} />
              <p id={`${id}-mood-hint`} className="text-[13px] text-muted-foreground">
                {t("team.sound.mood.hint")}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3">
        <Switch
          id={`${id}-voice`}
          checked={voice.on}
          disabled={disabled || (noVoice && !voice.on)}
          aria-describedby={`${id}-voice-hint`}
          onCheckedChange={(on) =>
            // It starts in the workspace's language, when a voice speaks it.
            setVoice({ on, ...(on && offered && !offered.languages.includes(language) ? { language: offered.languages.includes(offered.languageDefault) ? offered.languageDefault : (offered.languages[0] ?? language), voice: null } : {}) })
          }
        />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-voice`} className="text-sm font-medium">
              {t("team.sound.voice")}
            </label>
            <p id={`${id}-voice-hint`} className="text-[13px] text-muted-foreground">
              {t("team.sound.voice.hint")}
            </p>
            {noVoice && (
              <p role="status" className="text-[13px] font-semibold">
                {t("team.sound.voice.unavailable")}
              </p>
            )}
          </div>
          {voice.on && (
            <>
              <div className="space-y-1.5">
                <p id={`${id}-language`} className="text-[13px] font-medium">
                  {t("team.sound.language")}
                </p>
                <RadioGroup dir={locale === "ar" ? "rtl" : "ltr"} aria-labelledby={`${id}-language`} value={language} disabled={disabled} onValueChange={(next) => setVoice({ language: next as VoiceLanguage, voice: null })} className="flex flex-wrap gap-2">
                  {languages.map((each) => (
                    <label key={each} htmlFor={`${id}-language-${each}`} className="flex cursor-pointer items-center gap-2 rounded-xl border bg-card px-3 py-2 text-[13px] transition-colors hover:bg-subtle has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-subtle">
                      <RadioGroupItem id={`${id}-language-${each}`} value={each} />
                      {t(`team.sound.language.${each}`)}
                    </label>
                  ))}
                </RadioGroup>
              </div>
              {voices.length > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor={`${id}-who`} className="text-[13px] font-medium">
                    {t("team.sound.who")}
                  </label>
                  <Select value={voice.voice && voices.some((each) => each.key === voice.voice) ? voice.voice : ANY_VOICE} disabled={disabled} onValueChange={(next) => setVoice({ voice: next === ANY_VOICE ? null : next })}>
                    <SelectTrigger id={`${id}-who`} className="w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY_VOICE}>{t("team.sound.who.any")}</SelectItem>
                      {voices.map((each) => (
                        <SelectItem key={each.key} value={each.key}>
                          <bdi>{each.name}</bdi>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1.5">
                <label htmlFor={`${id}-script`} className="text-[13px] font-medium">
                  {t("team.sound.script")}
                </label>
                <Textarea id={`${id}-script`} rows={3} dir="auto" disabled={disabled} aria-invalid={tooLong || undefined} aria-describedby={`${id}-script-hint`} placeholder={t(`team.sound.script.placeholder.${language}`)} value={script} onChange={(event) => setVoice({ script: event.target.value })} />
                <p id={`${id}-script-hint`} className="text-[13px] text-muted-foreground">
                  {t("team.sound.script.hint")}
                  {scriptMax !== undefined && seconds !== null && seconds > 0 && ` ${t("team.sound.script.max", { max: String(scriptMax), seconds: String(seconds) })}`}
                </p>
                {/* Always there, so going over the length moves nothing. */}
                <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
                  {tooLong ? t("team.sound.script.tooLong", { count: String(script.length), max: String(scriptMax) }) : ""}
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
