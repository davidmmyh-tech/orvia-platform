import { Button } from "@orvistra/ui/ui/button";
import { Loader } from "@orvistra/ui/app/loader";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { Check, Mic, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { useVoice } from "./use-voice";
import { VoiceLevel } from "./voice-level";
import { clockText } from "./voice-rules";

/** The microphone in the message box: speak, then read what was written down before sending it. UI only; see useVoice. */
export function VoiceButton({ voice, disabled }: { voice: ReturnType<typeof useVoice>; disabled: boolean }) {
  const { t } = useT();
  if (voice.reading) return <Loader inline label={t("chat.voice.reading")} />;
  if (voice.seconds !== null)
    return (
      <div className="flex items-center gap-1">
        <span className="flex items-center gap-2 px-1">
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-error motion-safe:animate-pulse" />
          {voice.stream && <VoiceLevel stream={voice.stream} />}
        </span>
        <span dir="ltr" aria-hidden className="text-[13px] tabular-nums text-muted-foreground">
          {clockText(voice.seconds)}
        </span>
        <Button type="button" size="icon-sm" variant="ghost" className="rounded-full text-muted-foreground" aria-label={t("chat.voice.cancel")} onClick={voice.cancel}>
          <X aria-hidden />
        </Button>
        <Button type="button" size="icon-sm" variant="dark" className="rounded-full" aria-label={t("chat.voice.finish")} onClick={voice.finish}>
          <Check aria-hidden />
        </Button>
      </div>
    );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" size="icon-sm" variant="ghost" className="rounded-full text-muted-foreground" disabled={disabled || voice.waiting} aria-label={t("chat.voice.start")} onClick={voice.start}>
          <Mic aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t("chat.voice.start")}</TooltipContent>
    </Tooltip>
  );
}
