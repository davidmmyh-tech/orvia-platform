/** The longest one recording lasts, in seconds: mirrors the API's VOICE_SECONDS_MAX (core/ai/domain/voice-rules.ts), which holds credits for that much. */
export const VOICE_SECONDS_MAX = 120;

/** What a browser can record in, the first it knows being used. None named: the browser's own choice. */
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"] as const;
export const recordingType = (supports: (type: string) => boolean): string | undefined => TYPES.find(supports);

/** 75 as `1:15`. */
export const clockText = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** How loud a moment of sound is, 0 to 1, from the browser's samples (bytes, 128 is silence). Raised so that ordinary speech fills most of it. */
export function levelOf(samples: Uint8Array): number {
  if (samples.length === 0) return 0;
  const power = samples.reduce((sum, sample) => sum + ((sample - 128) / 128) ** 2, 0) / samples.length;
  return Math.min(1, Math.sqrt(power) * 5);
}
/** Under this it is a quiet room, not a voice. */
export const HEARD_LEVEL = 0.06;
/** How long nothing is heard before the person is told. */
export const QUIET_MS = 3_000;

/** What was said goes after what is already written, never over it. */
export const withSpoken = (written: string, spoken: string): string => (written.trim() === "" ? spoken : `${written.trimEnd()} ${spoken}`);
