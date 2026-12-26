/** Enough for speech, and what speech models work in: two minutes stay under the API's 4 MB. */
const RATE = 16_000;

/** Samples between -1 and 1 as a WAV file: one channel, 16 bits. */
export function wavOf(samples: Float32Array, rate: number): ArrayBuffer {
  const file = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(file);
  const words = (at: number, text: string) => [...text].forEach((letter, index) => view.setUint8(at + index, letter.charCodeAt(0)));
  words(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  words(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  words(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32_767), true));
  return file;
}

/**
 * A recording as WAV (ai-and-chat.md, Speaking). Each browser records in a kind of its own, and the
 * model refused Chrome's and Edge's (WebM, seen 2026-12-26); every one of them can turn its own into this.
 * One the browser cannot read back is sent as it was recorded.
 */
export async function toWav(recording: Blob): Promise<Blob> {
  try {
    const reader = new OfflineAudioContext(1, 1, RATE);
    // Read at the context's rate already.
    const sound = await reader.decodeAudioData(await recording.arrayBuffer());
    const mixed = new Float32Array(sound.length);
    for (let channel = 0; channel < sound.numberOfChannels; channel += 1) sound.getChannelData(channel).forEach((sample, index) => (mixed[index]! += sample / sound.numberOfChannels));
    return new Blob([wavOf(mixed, sound.sampleRate)], { type: "audio/wav" });
  } catch {
    return recording;
  }
}
