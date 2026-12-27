import type { PlayingRole } from "@/copy";

/**
 * The team as a small band (the home page's team section): eight beats, a line per role. Any
 * mix of beats sounds right together, since every note is from one five-note scale.
 */
export const BEATS = 8;
export const BEAT_MS = 270;

export type Tune = Record<PlayingRole, boolean[]>;

/** Each role's instrument: its sound, its two notes (the first half of the beats, the second), and how long it rings. */
const instruments: Record<PlayingRole, { wave: OscillatorType; notes: [number, number]; seconds: number; volume: number }> = {
  social: { wave: "triangle", notes: [523.25, 587.33], seconds: 0.35, volume: 0.2 },
  designer: { wave: "sine", notes: [659.25, 783.99], seconds: 0.5, volume: 0.18 },
  video: { wave: "square", notes: [392, 440], seconds: 0.14, volume: 0.05 },
  web: { wave: "sine", notes: [1046.5, 880], seconds: 0.6, volume: 0.1 },
  store: { wave: "triangle", notes: [130.81, 98], seconds: 0.45, volume: 0.36 },
  product: { wave: "triangle", notes: [261.63, 293.66], seconds: 0.3, volume: 0.22 },
};

const line = (beats: string) => [...beats].map((beat) => beat === "x");

/** What plays before the visitor changes anything. */
export const firstTune: Tune = {
  social: line("x..x..x."),
  designer: line("..x...x."),
  video: line(".x.x.x.x"),
  web: line("....x..."),
  store: line("x...x..."),
  product: line("..x..x.."),
};

/** Another tune: a steady low line, and the rest scattered lightly over it. */
export function randomTune(random: () => number = Math.random): Tune {
  const scatter = (share: number) => Array.from({ length: BEATS }, () => random() < share);
  return {
    social: scatter(0.4),
    designer: scatter(0.3),
    video: scatter(0.35),
    web: scatter(0.2),
    store: Array.from({ length: BEATS }, (_, beat) => beat % 4 === 0 || random() < 0.15),
    product: scatter(0.3),
  };
}

/** One note of a role's instrument, now. */
export function sound(context: AudioContext, role: PlayingRole, beat: number) {
  const { wave, notes, seconds, volume } = instruments[role];
  const now = context.currentTime;
  const tone = context.createOscillator();
  const level = context.createGain();
  tone.type = wave;
  tone.frequency.value = notes[beat < BEATS / 2 ? 0 : 1];
  level.gain.setValueAtTime(0, now);
  level.gain.linearRampToValueAtTime(volume, now + 0.008);
  level.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  tone.connect(level).connect(context.destination);
  tone.start(now);
  tone.stop(now + seconds);
}
