/**
 * What the team can and cannot make, said to the model wherever it speaks or works: the campaign
 * chat, a conversation with a role, the Team chat's plan and every task. One text, so a new
 * kind of work is turned on in one place (decided 2026-12-15): videos made from pictures were, on
 * 2026-12-25 (docs/features/videos.md). Fixed, so system turns stay cacheable. What a video's sound
 * can be is said apart (`soundMakesNote`), to whoever decides it: it depends on the models staff chose.
 */
export const MAKES_NOTE = [
  "The team makes text, pictures and short videos made from pictures. A video always starts from pictures, the person's own or ones the team made: each picture becomes a moving clip of a few seconds, and the clips are joined into one video, a few pictures at most. It is never made from words alone.",
  "The team makes no filmed footage, no one seen speaking, no song, no sound on its own without a video and no long video: never offer, plan or promise one. When one of those would help, say plainly that the team does not make it yet, and offer what it can make: a short video from pictures, or, for a video the person films themselves, the script, the shot list, the caption and a cover picture.",
].join("\n");

/** What of a video's sound can be made now: whether staff chose a model for it (`MediaRunner.soundOptions`). */
export interface SoundMade {
  music: boolean;
  voice: boolean;
}

/**
 * What a video's sound can be, said to the Team chat (in a chat and in a plan), which decides it.
 * Only what a model is chosen for is offered (stage 12: a voiceover was promised on a platform with
 * no voice): what is not there is said to be not available, so it is never planned or promised.
 */
export function soundMakesNote({ music, voice }: SoundMade): string {
  if (!music && !voice) return "Videos have no sound now: no music and no voiceover can be made. Never offer, plan or promise either; asked for one, say that it is not available yet and that the video is silent.";
  return [
    ...(music ? ["A video has light instrumental music under it, unless the person wants none: original, never a known song, never a named artist's style, never singing."] : ["A video has no music: none can be made now. Never offer, plan or promise it; asked for it, say that it is not available yet."]),
    ...(voice
      ? ["Only when it is asked for, a video has a voiceover: one voice reading a short script over the whole video, in Egyptian Arabic or English, spoken by the team's own voices: never a real person's voice, never a copy of one."]
      : ["A video has no voiceover: none can be made now. Never offer, plan or promise one; asked for one, say that it is not available yet."]),
  ].join(" ");
}
