/**
 * A spoken message (docs/features/ai-and-chat.md, Speaking): what a recording may be. Pure.
 */

/** The longest one recording may last, in seconds. The dashboard stops recording there; the hold covers it. */
export const VOICE_SECONDS_MAX = 120;
/** The largest recording taken: two minutes from every browser fits, and hours of quiet talk do not. */
export const VOICE_BYTES_MAX = 4 * 1024 * 1024;

const starts = (bytes: Buffer, text: string, at = 0): boolean => bytes.subarray(at, at + text.length).toString("latin1") === text;

/** What kind of sound file the bytes are, by the bytes themselves: what a browser records (WebM, MP4, Ogg), or WAV or MP3. Null: none of them. */
export function voiceTypeOf(bytes: Buffer): string | null {
  if (bytes.length >= 4 && bytes.readUInt32BE(0) === 0x1a45dfa3) return "audio/webm";
  if (starts(bytes, "ftyp", 4)) return "audio/mp4";
  if (starts(bytes, "OggS")) return "audio/ogg";
  if (starts(bytes, "RIFF") && starts(bytes, "WAVE", 8)) return "audio/wav";
  if (starts(bytes, "ID3") || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)) return "audio/mpeg";
  return null;
}
