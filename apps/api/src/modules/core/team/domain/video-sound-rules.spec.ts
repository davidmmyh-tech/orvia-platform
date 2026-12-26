import { defaultSound, draftSoundOf, MUSIC_MOOD_DEFAULT, MUSIC_RULES, musicPrompt, readDraftSound, readSound, scriptMax, soundIn, soundNote, soundOnlyNote, soundProblem, soundToMake, VOICE_CHARS_PER_SECOND, VOICE_SCRIPT_MAX, type VideoSound } from "./video-sound-rules";

const sound = (music: Partial<VideoSound["music"]> = {}, voice: Partial<VideoSound["voice"]> = {}): VideoSound => ({ music: { on: true, mood: "", ...music }, voice: { on: false, script: null, language: "ar", voice: null, ...voice } });
const VOICES = [
  { key: "nour", name: "Nour", languages: ["ar"] },
  { key: "adam", name: "Adam", languages: ["en"] },
];

describe("a video's sound", () => {
  it("is light music and no voiceover unless it says otherwise; no music for a video that loops, or one made before sound", () => {
    expect(defaultSound()).toEqual({ music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } });
    expect(defaultSound({ loop: true }).music.on).toBe(false);
    expect(defaultSound({ silent: true }).music.on).toBe(false);
    expect(defaultSound({ language: "en" }).voice.language).toBe("en");
    expect(readSound(undefined)).toEqual(defaultSound());
    expect(readSound("music please")).toEqual(defaultSound());
    expect(readSound(null, { silent: true }).music.on).toBe(false);
    // Sound that was written is not an old video's silence: a part left out takes today's default.
    expect(readSound({ voice: { on: true } }, { silent: true }).music.on).toBe(true);
    expect(readSound({ music: { on: "yes" }, voice: { on: "yes", language: "fr" } })).toEqual(defaultSound());
  });

  it("lets a script be as long as the video can hold, by one number", () => {
    expect(VOICE_CHARS_PER_SECOND).toBe(13);
    expect(scriptMax(5)).toBe(65);
    expect(scriptMax(15)).toBe(195);
    expect(scriptMax(45)).toBe(VOICE_SCRIPT_MAX);
    expect(scriptMax(600)).toBe(VOICE_SCRIPT_MAX);
    expect(scriptMax(0)).toBe(0);
  });

  it("asks for every piece of music with the same rules after its mood", () => {
    expect(MUSIC_RULES).toContain("Instrumental only. No singing, no lyrics, no spoken words");
    expect(MUSIC_RULES).toContain("Never a known song, tune, theme or jingle, and never in the style of a named artist");
    expect(MUSIC_RULES).toContain("Light and low");
    expect(musicPrompt("soft piano, unhurried")).toBe(`Background music for a short product video. Mood: soft piano, unhurried.\n${MUSIC_RULES}`);
    expect(musicPrompt("")).toContain(`Mood: ${MUSIC_MOOD_DEFAULT}.`);
    expect(musicPrompt("").endsWith(MUSIC_RULES)).toBe(true);
  });
});

describe("what the Videographer is told of the sound", () => {
  it("writes the mood and the script only where they were left to it, and only for what can be made", () => {
    // Music with no mood decided: it writes one.
    const mood = soundNote({ sound: sound(), seconds: 15, music: true, voice: true })!;
    expect(mood).toContain("[The video's sound]");
    expect(mood).toContain("### Music");
    expect(mood).not.toContain("### Voiceover");
    // A decided mood stands.
    const decided = soundNote({ sound: sound({ mood: "soft piano" }), seconds: 15, music: true, voice: true })!;
    expect(decided).toContain("in this mood, which was decided: soft piano. Write nothing for it.");
    expect(decided).not.toContain("### Music");
    // A voiceover with no script: it writes it, to the video's length, in Egyptian Arabic.
    const script = soundNote({ sound: sound({ on: false }, { on: true }), seconds: 15, music: true, voice: true })!;
    expect(script).toContain("### Voiceover");
    expect(script).toContain("Egyptian Arabic, as people in Egypt speak it every day (never formal Arabic)");
    expect(script).toContain("The video is 15 seconds long, so the script is at most 195 characters");
    expect(script).toContain("No price, offer, date or claim that the brief or the task does not state");
    expect(soundNote({ sound: sound({ on: false }, { on: true, language: "en" }), seconds: 10, music: true, voice: true })).toContain("in English, in one block");
    // The person's own script is spoken as written.
    const own = soundNote({ sound: sound({ on: false }, { on: true, script: "My words." }), seconds: 15, music: true, voice: true })!;
    expect(own).toContain("Write no script.");
    expect(own).not.toContain("### Voiceover");
    expect(own).not.toContain("My words.");
  });

  it("says nothing of sound that is off, or that no model makes now", () => {
    expect(soundNote({ sound: sound({ on: false }), seconds: 15, music: true, voice: true })).toBeNull();
    expect(soundNote({ sound: sound({}, { on: true }), seconds: 15, music: false, voice: false })).toBeNull();
    // No speech model: music alone is told.
    const music = soundNote({ sound: sound({}, { on: true }), seconds: 15, music: true, voice: false })!;
    expect(music).toContain("### Music");
    expect(music).not.toContain("Voiceover");
  });

  it("reads what it wrote for the sound, and leaves the clips as they were", () => {
    const text = ["A note.", "### Clip 1", "Steam rises.", "### Clip 2", "Light passes.", "### Music", "soft piano,   unhurried", "### Voiceover", "أهلاً بيكم.", "", "اطلبوا النهارده."].join("\n");
    expect(soundIn(text, 10)).toEqual({ script: "أهلاً بيكم.\nاطلبوا النهارده.", mood: "soft piano, unhurried", rest: "A note.\n### Clip 1\nSteam rises.\n### Clip 2\nLight passes." });
    // Either block alone, in other spellings, and with its words on the heading's line.
    expect(soundIn("### Clip 1\nIt turns.\n## Voice-over: Welcome in.", 10)).toMatchObject({ script: "Welcome in.", mood: null, rest: "### Clip 1\nIt turns." });
    expect(soundIn("### Clip 1\nIt turns.", 10)).toEqual({ script: null, mood: null, rest: "### Clip 1\nIt turns." });
    // A block ends at the next heading: a scene after it is still a scene.
    expect(soundIn("### Music\ncalm\n### Scene 1\nMovement: It turns.", 10)).toEqual({ script: null, mood: "calm", rest: "### Scene 1\nMovement: It turns." });
  });

  it("cuts a script it wrote too long at the end of a word, to what the video holds", () => {
    const long = Array.from({ length: 30 }, () => "welcome").join(" ");
    const { script } = soundIn(`### Voiceover\n${long}`, 5);
    expect(script!.length).toBeLessThanOrEqual(scriptMax(5));
    expect(script!.endsWith("welcome")).toBe(true);
    expect(long.startsWith(script!)).toBe(true);
  });

  it("is told, for sound alone, that the video stays as it is", () => {
    const note = soundOnlyNote("### Clip 1\nSteam rises.");
    expect(note).toContain("write no clip, no scene and no still");
    expect(note).toContain("### Clip 1\nSteam rises.");
  });
});

describe("the sound a person sends", () => {
  const offered = { music: true, voices: VOICES };

  it("is taken with no voiceover whatever is offered, and with music that no model makes", () => {
    expect(soundProblem(sound(), 15, { music: false, voices: [] })).toBeNull();
    expect(soundProblem(sound({ on: false }), 15, offered)).toBeNull();
  });

  it("is refused with a voiceover nobody can speak as sent", () => {
    expect(soundProblem(sound({}, { on: true }), 15, { music: true, voices: [] })).toEqual({ field: "sound.voice.on", rule: "unavailable" });
    expect(soundProblem(sound({}, { on: true, language: "en" }), 15, { music: true, voices: [VOICES[0]!] })).toEqual({ field: "sound.voice.language", rule: "isIn" });
    // A voice offered for another language only.
    expect(soundProblem(sound({}, { on: true, voice: "adam" }), 15, offered)).toEqual({ field: "sound.voice.voice", rule: "isIn" });
    expect(soundProblem(sound({}, { on: true, voice: "nobody" }), 15, offered)).toEqual({ field: "sound.voice.voice", rule: "isIn" });
    expect(soundProblem(sound({}, { on: true, voice: "nour" }), 15, offered)).toBeNull();
    expect(soundProblem(sound({}, { on: true }), 15, offered)).toBeNull();
  });

  it("never cuts the person's own script: one longer than the video holds is refused", () => {
    expect(soundProblem(sound({}, { on: true, script: "x".repeat(65) }), 5, offered)).toBeNull();
    expect(soundProblem(sound({}, { on: true, script: "x".repeat(66) }), 5, offered)).toEqual({ field: "sound.voice.script", rule: "maxLength" });
  });
});

describe("the sound that is made", () => {
  it("is what was decided, filled with what the Videographer wrote for the parts left to it", () => {
    const made = soundToMake(sound({}, { on: true, voice: "nour" }), { script: "أهلاً بيكم.", mood: "soft piano" });
    expect(made).toEqual({ music: musicPrompt("soft piano"), mood: "soft piano", voice: { text: "أهلاً بيكم.", language: "ar", voice: "nour" } });
    // What the person decided always stands.
    const own = soundToMake(sound({ mood: "warm oud" }, { on: true, script: "My words." }), { script: "Other words.", mood: "soft piano" });
    expect(own).toMatchObject({ mood: "warm oud", voice: { text: "My words." } });
    // Nothing written for the mood: the default one. No script from anyone: no voice.
    expect(soundToMake(sound({}, { on: true }), { script: null, mood: null })).toEqual({ music: musicPrompt(MUSIC_MOOD_DEFAULT), mood: MUSIC_MOOD_DEFAULT, voice: null });
    expect(soundToMake(sound({ on: false }), { script: "Words.", mood: "calm" })).toEqual({ music: null, mood: null, voice: null });
  });

  it("is kept with the draft as it came out, and read back", () => {
    const decided = sound({}, { on: true });
    const asked = soundToMake(decided, { script: "أهلاً بيكم.", mood: "soft piano" });
    const on = draftSoundOf(decided, asked, { music: "on", voice: "on", voiceKey: "nour" });
    expect(on).toEqual({ music: "on", mood: "soft piano", voice: "on", script: "أهلاً بيكم.", language: "ar", voiceKey: "nour" });
    expect(readDraftSound(JSON.parse(JSON.stringify(on)))).toEqual(on);
    // A part that was not made says why, and keeps nothing of it.
    expect(draftSoundOf(decided, asked, { music: "unavailable", voice: "failed", voiceKey: null })).toEqual({ music: "unavailable", mood: null, voice: "failed", script: null, language: null, voiceKey: null });
    // A voiceover nobody wrote a script for was not made.
    const none = soundToMake(decided, { script: null, mood: null });
    expect(draftSoundOf(decided, none, { music: "on", voice: "off", voiceKey: null }).voice).toBe("failed");
    // A video made before sound has none.
    expect(readDraftSound(null)).toBeNull();
    expect(readDraftSound({ music: "loud" })).toMatchObject({ music: "off", voice: "off" });
  });
});
