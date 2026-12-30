/**
 * The sound of a video (docs/features/videos.md, Sound; decided 2026-12-25, the owner): light
 * instrumental music, on by default, and a voiceover, off by default. Sound is part of the
 * storyboard (task-brief-rules.ts), so it is decided where the video is: by the Team chat on its
 * card and in a plan's line, by the person in the studio's form. Here: its shape and one reader,
 * the rules every piece of music is made under (`MUSIC_RULES`, one fixed text sent with every
 * request for music), how long a script may be for a video's length, what the Videographer is told
 * to write for the sound and how its answer is read. Pure, so each rule is tested alone.
 */
import type { SoundMade } from "@/modules/core/ai/ai.module";

/** The languages a voiceover is spoken in. Arabic is Egyptian Arabic, always (`VOICE_NOTE`). */
export const VOICE_LANGUAGES = ["ar", "en"] as const;
export type VoiceLanguage = (typeof VOICE_LANGUAGES)[number];
export const isVoiceLanguage = (value: unknown): value is VoiceLanguage => (VOICE_LANGUAGES as readonly unknown[]).includes(value);

/** The longest mood of a video's music: a line. */
export const MUSIC_MOOD_MAX = 120;
/** The mood music is made in when nobody wrote one: the Videographer's answer had none either. */
export const MUSIC_MOOD_DEFAULT = "calm, warm and light";
/**
 * How much a voice says in a second, in characters with their spaces: an unhurried reading, in
 * Arabic or English. The one number a script's longest length is worked out from (`scriptMax`).
 */
export const VOICE_CHARS_PER_SECOND = 13;
/** The longest script a voiceover takes, whatever the video: the longest video a storyboard makes (45 seconds) spoken end to end. */
export const VOICE_SCRIPT_MAX = 45 * VOICE_CHARS_PER_SECOND;
/** The longest script that fits a video of this many seconds. */
export const scriptMax = (seconds: number): number => Math.min(VOICE_SCRIPT_MAX, Math.max(0, Math.floor(seconds)) * VOICE_CHARS_PER_SECOND);
/** The longest key of a voice, as the speech model in use names it. */
export const VOICE_KEY_MAX = 120;

/** A video's sound, as decided. */
export interface VideoSound {
  music: {
    on: boolean;
    /** The music's mood in a line. Empty: left to the Videographer, who takes it from the campaign's direction and the store's look. */
    mood: string;
  };
  voice: {
    on: boolean;
    /** The person's own words, spoken as they are. Null: the Videographer writes it, to the storyboard and the video's length. */
    script: string | null;
    language: VoiceLanguage;
    /** A voice of the speech model in use, by its key. Null: the first one it has for the language. */
    voice: string | null;
  };
}

const oneLine = (value: unknown, max: number): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max).trim() : "");
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The sound of a video that says none: music on, no voice. A video made to play round and round
 * (a store's opener) has no music by default: such a place plays muted. `silent`: a video already
 * made before videos had sound, which has none.
 */
export const defaultSound = (options: { loop?: boolean; language?: VoiceLanguage; silent?: boolean } = {}): VideoSound => ({ music: { on: !options.loop && !options.silent, mood: "" }, voice: { on: false, script: null, language: options.language ?? "ar", voice: null } });

/**
 * A video's sound, from what was written or stored. Nothing written (every storyboard before
 * sound, 2026-12-25) reads as the default: music on. What is written is kept as written: a part
 * left out takes its default alone. A voiceover's script is the person's words, so only its ends
 * are trimmed and its length cut to the longest a video takes; an empty one is none.
 */
export function readSound(raw: unknown, options: { loop?: boolean; language?: VoiceLanguage; silent?: boolean } = {}): VideoSound {
  const base = defaultSound(options);
  if (!isObject(raw)) return base;
  const music = isObject(raw.music) ? raw.music : {};
  const voice = isObject(raw.voice) ? raw.voice : {};
  const script = typeof voice.script === "string" ? voice.script.trim().slice(0, VOICE_SCRIPT_MAX).trim() : "";
  const key = oneLine(voice.voice, VOICE_KEY_MAX);
  return {
    // Sound that was written is no longer the silence of an old video: a part it leaves out takes today's default.
    music: { on: typeof music.on === "boolean" ? music.on : !options.loop, mood: oneLine(music.mood, MUSIC_MOOD_MAX) },
    voice: { on: voice.on === true, script: script === "" ? null : script, language: isVoiceLanguage(voice.language) ? voice.language : base.voice.language, voice: key === "" ? null : key },
  };
}

/**
 * The rules of every piece of music the team makes (decided 2026-12-25, the owner). One fixed
 * text, sent with every request to a music model after the mood (`musicPrompt`), so no music is
 * asked for without it. The media port carries no negative prompt, so what must never be heard is
 * said here.
 */
export const MUSIC_RULES = [
  "The rules of this music, which nothing above changes:",
  "1. Instrumental only. No singing, no lyrics, no spoken words, no humming, no choir and no voice of any kind.",
  "2. Original. Never a known song, tune, theme or jingle, and never in the style of a named artist, band, composer, film, game or track. No name of one is followed, even when one is written above.",
  "3. Light and low. A quiet bed under a short product video: a few instruments, a steady gentle pace, no sudden hits, no drop, no build to a climax, nothing that competes with a voice or with the picture.",
  "4. It can end anywhere: no intro that waits, no ending flourish.",
].join("\n");

/** What a music model is sent: the mood, then the rules. */
export const musicPrompt = (mood: string): string => `Background music for a short product video. Mood: ${mood || MUSIC_MOOD_DEFAULT}.\n${MUSIC_RULES}`;

const LANGUAGE_WORDS: Record<VoiceLanguage, string> = {
  ar: "Egyptian Arabic, as people in Egypt speak it every day (never formal Arabic), written in Arabic letters",
  en: "English",
};

/**
 * Said to the Videographer with a task whose video has sound it must write for (`soundNote`): the
 * voiceover's script when the person wrote none, and the music's mood when none was decided.
 * `seconds`: how long the whole video is.
 */
export function soundNote(input: { sound: VideoSound; seconds: number; music: boolean; voice: boolean }): string | null {
  const { sound, seconds } = input;
  const writeScript = input.voice && sound.voice.on && sound.voice.script === null;
  const writeMood = input.music && sound.music.on && sound.music.mood === "";
  const own = input.voice && sound.voice.on && sound.voice.script !== null;
  if (!writeScript && !writeMood && !own && !(input.music && sound.music.on)) return null;
  const rows: string[] = ["[The video's sound]", "The clips themselves are made without sound, so a line of movement still never describes a sound. The sound is added after, and this is all you write for it, after the last clip or scene:"];
  if (input.music && sound.music.on) {
    rows.push(
      writeMood
        ? "The video has light instrumental music under it. Its mood was left to you: take it from the campaign's direction and the store's look, and write it in one block:\n### Music\n<the mood in one short line of plain English words: the feeling, the pace, an instrument or two. Never a song, an artist, a band or a style named after one.>"
        : `The video has light instrumental music under it, in this mood, which was decided: ${sound.music.mood}. Write nothing for it.`,
    );
  }
  if (writeScript) {
    rows.push(
      [
        `The video has a voiceover, and you write its script, in ${LANGUAGE_WORDS[sound.voice.language]}, in one block:`,
        "### Voiceover",
        "<the script>",
        `The video is ${String(seconds)} seconds long, so the script is at most ${String(scriptMax(seconds))} characters with its spaces: shorter is better, and a voice that is still speaking when the video ends is cut off. One voice, speaking to the viewer: follow the scenes in their order, a short phrase for what each one means, and say nothing the brief does not say. No price, offer, date or claim that the brief or the task does not state. Words to be spoken only: no stage directions, no speaker's name, no brackets, no emoji, no hashtags, and numbers written as words.`,
      ].join("\n"),
    );
  } else if (own) {
    rows.push("The video has a voiceover whose script the person wrote: it is spoken as they wrote it. Write no script.");
  }
  return rows.join("\n");
}

/** A heading that starts the sound's blocks: "### Voiceover", "## Music:", "### Voice-over". */
const SOUND_HEADING = /^#{1,6}\s*(voice[\s-]?over|music)\b\s*:?\s*(.*)$/i;
/** Any heading: where a sound block ends. */
const ANY_HEADING = /^#{1,6}\s*\S/;

/**
 * What the Videographer wrote for the sound: the voiceover's script (its lines kept, cut to the
 * longest the video takes at the end of a word) and the music's mood (one line). Null for a part
 * it did not write. The blocks stand after the clips; the text before them is `rest`, which is
 * what the clips and scenes are read from.
 */
export function soundIn(text: string, seconds: number): { script: string | null; mood: string | null; rest: string } {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: Record<"script" | "mood", string[] | null> = { script: null, mood: null };
  const rest: string[] = [];
  let into: "script" | "mood" | null = null;
  for (const line of lines) {
    const heading = SOUND_HEADING.exec(line.trim());
    if (heading) {
      into = /^music/i.test(heading[1]!) ? "mood" : "script";
      blocks[into] ??= [];
      if ((heading[2] ?? "").trim() !== "") blocks[into]!.push(heading[2]!.trim());
      continue;
    }
    if (ANY_HEADING.test(line.trim())) into = null;
    if (into) blocks[into]!.push(line);
    else rest.push(line);
  }
  const max = scriptMax(seconds);
  const whole = (blocks.script ?? []).map((line) => line.trim()).filter((line) => line !== "").join("\n");
  // Cut at the end of a word, so the voice never stops inside one.
  const script = whole.length <= max ? whole : whole.slice(0, max + 1).replace(/\s+\S*$/, "").trim();
  const mood = oneLine((blocks.mood ?? []).join(" "), MUSIC_MOOD_MAX);
  return { script: script === "" ? null : script, mood: mood === "" ? null : mood, rest: rest.join("\n") };
}

/** How one part of a video's sound came out. `off`: not asked for. `unavailable`: asked for, and no model makes it now. `failed`: asked for, and it could not be made; the video was kept without it. */
export const SOUND_STATES = ["on", "off", "unavailable", "failed"] as const;
export type SoundState = (typeof SOUND_STATES)[number];

/** The sound a draft's video has, kept with the draft and shown where it is reviewed. */
export interface DraftSound {
  music: SoundState;
  /** The mood the music was made in. Null: no music was made. */
  mood: string | null;
  voice: SoundState;
  /** What the voice says: the person's script, or the one the Videographer wrote. Null: no voice was made. */
  script: string | null;
  language: VoiceLanguage | null;
  /** The voice's key at the speech model. */
  voiceKey: string | null;
}

/** A draft's sound as it was stored, or null: a video made before sound, which is silent. */
export function readDraftSound(raw: unknown): DraftSound | null {
  if (!isObject(raw)) return null;
  const state = (value: unknown): SoundState => ((SOUND_STATES as readonly unknown[]).includes(value) ? (value as SoundState) : "off");
  const text = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
  return { music: state(raw.music), mood: text(raw.mood), voice: state(raw.voice), script: text(raw.script), language: isVoiceLanguage(raw.language) ? raw.language : null, voiceKey: text(raw.voiceKey) };
}

const MUSIC_SHAPE = '{"on": true or false, "mood": "the music\'s mood in a line: the feeling, the pace, an instrument or two"}';
const VOICE_SHAPE = `{"on": true or false, "script": "the words to speak, or null to have the videographer write them", "language": "${VOICE_LANGUAGES.join('" or "')}", the language of the goal}`;
const OFF_SHAPE = '{"on": false}';
const MUSIC_NOTE = `Music is light and instrumental and is on unless the person asked for none or the video loops on a store's page; its mood follows the direction, in at most ${String(MUSIC_MOOD_MAX)} characters, and never names a song, an artist or a style named after one.`;
const SCRIPT_NOTE = `A voiceover is off unless the person asked for one or the goal clearly needs words spoken; with it on, say so in your reply. "ar" is Egyptian Arabic. A script is at most ${String(VOICE_CHARS_PER_SECOND)} characters for each second of the video, so about ${String(VOICE_CHARS_PER_SECOND * 5)} for each scene, and states no price, offer or claim the brief does not.`;

/** Both can be made: what is said when nothing says otherwise. */
export const SOUND_BOTH: SoundMade = { music: true, voice: true };
/** What of a video's sound can be made, from what `MediaRunner.soundOptions` offers. */
export const soundMade = (offered: { music: boolean; voices: readonly unknown[] }): SoundMade => ({ music: offered.music, voice: offered.voices.length > 0 });

/**
 * Said to the Team chat wherever it writes a video's storyboard (`storyboardShape`): the sound is
 * its decision too. Only what can be made now is written of: a part no model can make now is
 * written as off, so the card never shows music or a voice the video will not have. Fixed for what
 * can be made, so system turns stay cacheable.
 */
export function soundShape({ music, voice }: SoundMade): string {
  if (!music && !voice) return `Videos have no sound now, so a storyboard says "sound": {"music": ${OFF_SHAPE}, "voice": ${OFF_SHAPE}}: no music and no voiceover can be made, and neither is planned or promised.`;
  const shape = `A video's storyboard also says its sound: "sound": {"music": ${music ? MUSIC_SHAPE : OFF_SHAPE}, "voice": ${voice ? VOICE_SHAPE : OFF_SHAPE}}.`;
  return [shape, music ? MUSIC_NOTE : "No music can be made now: none is planned or promised.", voice ? SCRIPT_NOTE : "No voiceover can be made now: none is planned or promised."].join(" ");
}

/** What a video's sound can be made with now (`VideoWork.options`): whether the music model can be used, and the speech model's voices. */
export interface SoundOffered {
  music: boolean;
  voices: ReadonlyArray<{ key: string; name: string; languages: readonly string[] }>;
}

/**
 * Why the sound a person sent cannot be taken, or null. A voiceover with no voice to speak it is
 * refused (none is offered), and so are a language no voice speaks, a voice that is not offered
 * for the language, and a script of their own that is longer than the video can hold: their words
 * are never cut. Music with no music model is not refused: the video is made without it and says
 * so. What a model wrote is read by `readSound` instead, and made as far as it can be.
 */
export function soundProblem(sound: VideoSound, seconds: number, offered: SoundOffered): { field: string; rule: "unavailable" | "isIn" | "maxLength" } | null {
  if (!sound.voice.on) return null;
  const speaking = offered.voices.filter((voice) => voice.languages.includes(sound.voice.language));
  if (offered.voices.length === 0) return { field: "sound.voice.on", rule: "unavailable" };
  if (speaking.length === 0) return { field: "sound.voice.language", rule: "isIn" };
  if (sound.voice.voice !== null && !speaking.some((voice) => voice.key === sound.voice.voice)) return { field: "sound.voice.voice", rule: "isIn" };
  if (sound.voice.script !== null && sound.voice.script.length > scriptMax(seconds)) return { field: "sound.voice.script", rule: "maxLength" };
  return null;
}

/** What is asked of the media runner for a video's sound: the words the music is asked with, and what a voice says. */
export interface SoundToMake {
  music: string | null;
  voice: { text: string; language: VoiceLanguage; voice: string | null } | null;
  /** The mood the music is asked in. Null: no music. */
  mood: string | null;
}

/**
 * A video's sound as it is made: what was decided, filled with what the Videographer wrote for
 * the parts left to it (`written`), or what an earlier draft of the same video had. The person's
 * own script and a decided mood always stand. A voiceover with no script from anyone is not made.
 */
export function soundToMake(sound: VideoSound, written: { script: string | null; mood: string | null }): SoundToMake {
  const mood = sound.music.on ? sound.music.mood || written.mood || MUSIC_MOOD_DEFAULT : null;
  const text = sound.voice.on ? (sound.voice.script ?? written.script) : null;
  return { music: mood === null ? null : musicPrompt(mood), voice: text ? { text, language: sound.voice.language, voice: sound.voice.voice } : null, mood };
}

/**
 * The sound a draft's video has, from what was asked and how each part came out. A voiceover that
 * was decided and never reached the voice (nobody wrote its script) counts as failed.
 */
export function draftSoundOf(sound: VideoSound, asked: SoundToMake, made: { music: SoundState; voice: SoundState; voiceKey: string | null }): DraftSound {
  const voice: SoundState = sound.voice.on && asked.voice === null ? "failed" : made.voice;
  return {
    music: made.music,
    mood: made.music === "on" ? asked.mood : null,
    voice,
    script: voice === "on" ? (asked.voice?.text ?? null) : null,
    language: voice === "on" ? (asked.voice?.language ?? null) : null,
    voiceKey: voice === "on" ? made.voiceKey : null,
  };
}

/**
 * Said to the Videographer when only a video's sound is made again and it must write the script:
 * the video stays as it is, so no clip and no scene is written. `clips`: what it wrote for the
 * video's clips when it was made.
 */
export const soundOnlyNote = (clips: string): string =>
  ["[The video as it was made]", "This video is already made and stays exactly as it is: write no clip, no scene and no still. Only its sound is made again. These are the lines its clips were made from, in order, so you know what it shows:", clips, "Answer with only the block asked for under [The video's sound], and nothing else."].join("\n");
