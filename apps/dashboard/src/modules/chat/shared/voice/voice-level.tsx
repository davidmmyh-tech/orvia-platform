import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { HEARD_LEVEL, levelOf, QUIET_MS } from "./voice-rules";

const BARS = 7;
/** How often the bars move. */
const STEP_MS = 80;
const LOWEST = 0.12;

/**
 * How loud the person is while a message is recorded (ai-and-chat.md, Speaking): bars that follow
 * their voice, so they see they are heard, and words when nothing was heard for a while (a muted
 * or a wrong microphone). The bars are moved in place, without drawing the message box again.
 */
export function VoiceLevel({ stream }: { stream: MediaStream }) {
  const { t } = useT();
  const bars = useRef<HTMLSpanElement>(null);
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    // A browser that cannot measure still records: the clock alone then shows it.
    if (typeof AudioContext === "undefined") return;
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    const source = audio.createMediaStreamSource(stream);
    source.connect(analyser);
    // Some browsers start it asleep.
    void audio.resume().catch(() => undefined);
    const samples = new Uint8Array(analyser.fftSize);
    const levels: number[] = Array.from({ length: BARS }, () => 0);
    let heardAt = Date.now();
    const timer = setInterval(() => {
      // Asleep, it measures nothing: that is not a quiet person.
      if (audio.state !== "running") {
        heardAt = Date.now();
        return;
      }
      analyser.getByteTimeDomainData(samples);
      const level = levelOf(samples);
      levels.shift();
      levels.push(level);
      [...(bars.current?.children ?? [])].forEach((bar, index) => {
        (bar as HTMLElement).style.transform = `scaleY(${Math.max(LOWEST, levels[index]!)})`;
      });
      if (level >= HEARD_LEVEL) heardAt = Date.now();
      setQuiet(Date.now() - heardAt >= QUIET_MS);
    }, STEP_MS);
    return () => {
      clearInterval(timer);
      source.disconnect();
      void audio.close().catch(() => undefined);
    };
  }, [stream]);
  return (
    <>
      <span ref={bars} aria-hidden data-testid="voice-level" className="flex h-5 items-center gap-0.5">
        {Array.from({ length: BARS }, (_, index) => (
          <span key={index} className="h-full w-[3px] rounded-full bg-primary transition-transform duration-75" style={{ transform: `scaleY(${LOWEST})` }} />
        ))}
      </span>
      <span role="status" className="text-[13px] font-semibold">
        {quiet ? t("chat.voice.quiet") : <span className="sr-only sm:not-sr-only">{t("chat.voice.recording")}</span>}
      </span>
    </>
  );
}
