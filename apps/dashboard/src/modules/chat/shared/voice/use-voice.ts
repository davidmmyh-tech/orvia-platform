import { errorKeyOf } from "@orvistra/api-client/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { meQuery } from "@/lib/session";
import { writeDown } from "../chat.service";
import { toWav } from "./to-wav";
import { recordingType, VOICE_SECONDS_MAX } from "./voice-rules";

/** Whether this browser can record: never on a page that is not secure. */
export const canRecord = (): boolean => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/**
 * Speaking a message (ai-and-chat.md, Speaking): records, at most VOICE_SECONDS_MAX, then has it
 * written down and hands the words to `onText`. Nothing is sent, and the microphone is let go when
 * the recording ends, is cancelled or the page goes. No markup.
 */
export function useVoice(workspaceId: string, onText: (text: string) => void) {
  const queryClient = useQueryClient();
  const [seconds, setSeconds] = useState<number | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<"chat.voice.blocked" | "chat.voice.none" | null>(null);
  const recorder = useRef<{ stop: (keep: boolean) => void } | null>(null);
  const gone = useRef(false);
  const read = useMutation({
    mutationFn: async (recording: Blob) => writeDown(workspaceId, await toWav(recording)),
    onSuccess: ({ text }) => {
      if (!gone.current) onText(text);
    },
    // The credits left, in the top bar.
    onSettled: () => queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  });

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      recorder.current?.stop(false);
    };
  }, []);

  const start = async () => {
    setProblem(null);
    read.reset();
    setAsking(true);
    let heard: MediaStream;
    try {
      heard = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      setProblem(error instanceof DOMException && error.name === "NotFoundError" ? "chat.voice.none" : "chat.voice.blocked");
      return;
    } finally {
      setAsking(false);
    }
    const letGo = () => heard.getTracks().forEach((track) => track.stop());
    if (gone.current) return letGo();
    const type = recordingType((each) => MediaRecorder.isTypeSupported(each));
    const media = new MediaRecorder(heard, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 });
    const parts: Blob[] = [];
    let keep = true;
    const began = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - began) / 1000);
      setSeconds(Math.min(passed, VOICE_SECONDS_MAX));
      if (passed >= VOICE_SECONDS_MAX) recorder.current?.stop(true);
    }, 250);
    media.ondataavailable = (event) => {
      if (event.data.size > 0) parts.push(event.data);
    };
    media.onstop = () => {
      clearInterval(timer);
      letGo();
      recorder.current = null;
      setSeconds(null);
      setStream(null);
      if (keep && parts.length > 0) read.mutate(new Blob(parts, { type: media.mimeType }));
    };
    recorder.current = {
      stop: (kept) => {
        keep = kept;
        if (media.state !== "inactive") media.stop();
      },
    };
    setSeconds(0);
    setStream(heard);
    media.start();
  };

  return {
    /** How long it has recorded; null when it is not recording. */
    seconds,
    /** What the microphone hears while it records, for its level (voice-level.tsx). */
    stream,
    /** The browser is asking for the microphone, or the recording is being written down. */
    waiting: asking || read.isPending,
    reading: read.isPending,
    /** A text's key: why it could not record, or what the API answered. */
    error: problem ?? (read.error ? errorKeyOf(read.error) : null),
    start: () => void start(),
    /** Ends the recording and has it written down. */
    finish: () => recorder.current?.stop(true),
    cancel: () => recorder.current?.stop(false),
  };
}
