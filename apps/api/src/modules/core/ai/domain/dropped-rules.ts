/**
 * What of the Team chat's work could not be read (docs/features/ai-and-chat.md, Proposals; plan 17
 * stage 12): one shape for every loss, from a whole item down to a price with no product to read
 * it from, so nothing the model wrote disappears without anyone knowing. The model is told each
 * loss precisely, once, and writes the work again (`correctionTurn`); what is still lost is told
 * to the person as a key (`droppedParts`), worded by the apps. A plan written on the plan page
 * follows the same rule. Pure: no database and no model.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";

/**
 * What the person is told is missing, from the whole to the detail. `part`: a role's part of the
 * work. `brief`: what was decided for a task (it stands, and its role works from the task's words).
 * `scene`: a scene of a video. `picture`: a picture of a set. `photo`: a photo that was to be
 * worked from. `put_on`: something that was to be written on a piece (a price, a name, an offer).
 * `apart`: work that is made on its own and was written beside work it is never part of (a 3D model
 * beside a campaign): nothing to write again, only to ask for alone.
 */
export const DROPPED_PARTS = ["part", "brief", "scene", "picture", "photo", "put_on", "apart"] as const;
export type DroppedPart = (typeof DROPPED_PARTS)[number];

export interface Dropped {
  part: DroppedPart;
  /** Where in what was written, as keys and places only ("items.0.tasks.1.brief"): logged, and told to the model. */
  path: string;
  /** Why, as a word of ours: logged. Never what was written. */
  code: string;
  /** For the model alone: what is wrong and what is taken in its place. Never logged and never shown. */
  fix: string;
}

/** Takes one loss, where a reader finds it. */
export type Drop = (dropped: Dropped) => void;

/** The same taker one level up: what a reader reports is under `at` there. */
export const dropAt = (drop: Drop | undefined, at: string | number): Drop | undefined => drop && ((dropped) => drop({ ...dropped, path: [String(at), dropped.path].filter((part) => part !== "").join(".") }));

/** Each thing the person is told of, once, the largest first. */
export const droppedParts = (dropped: readonly Pick<Dropped, "part">[]): DroppedPart[] => DROPPED_PARTS.filter((part) => dropped.some((each) => each.part === part));

const PART_WORDS: Record<DroppedPart, string> = { part: "a whole part of the work", brief: "what was decided for a task", scene: "a scene of the video", picture: "a picture of the set", photo: "a photo to work from", put_on: "something to be written on a piece", apart: "work that is only made on its own" };

/**
 * What of a work was left out of its card, for the model: the card says it to the person, who asks
 * why, and with no word of it here the model answered that all was well. "" when nothing was.
 */
export const droppedNote = (dropped: readonly DroppedPart[]): string => {
  const unread = dropped.filter((part) => part !== "apart");
  const lost =
    unread.length === 0
      ? ""
      : `Left out of it, because it could not be read as you wrote it: ${unread.map((part) => PART_WORDS[part]).join(", ")}. The card tells the person so. It is not in the work, and neither waiting nor confirming brings it back. Asked about it, say plainly that it was left out, never that it is ready or waits for them, and propose the missing thing again.`;
  const apart = dropped.includes("apart") ? "Left out of it, because it is never part of a campaign: a 3D model. The card tells the person so. Never put it beside a campaign again: propose it alone, and only once the campaign's card is confirmed or put aside, since a new card takes the place of one that waits." : "";
  return [lost, apart].filter(Boolean).join("\n");
};

/** What was kept with a stored work, read back: only keys known now. */
export const readDroppedParts = (stored: unknown): DroppedPart[] => (Array.isArray(stored) ? DROPPED_PARTS.filter((part) => stored.includes(part)) : []);

/** The losses as a log may hold them: where and why, never what was written. */
export const droppedForLog = (dropped: readonly Dropped[]): string[] => dropped.slice(0, 20).map((each) => `${each.path || "block"}: ${each.code}`);

/** The most losses told to the model at once: past it, one more line would not be read. */
const TOLD_MAX = 12;
/** The losses as lines for the model. */
export const droppedLines = (dropped: readonly Dropped[]): string => dropped.slice(0, TOLD_MAX).map((each) => `- ${each.path || "the block"}: ${each.fix}`).join("\n");

/**
 * Asks the model, once, to write a work again that could not be read whole. Its words are already
 * with the person, so only the block is asked for. `help`: facts it needs to put it right (the
 * store's products with their ids).
 */
export const correctionTurn = (dropped: readonly Dropped[], opening: string, help = ""): TextTurn => ({
  role: "user",
  content: [
    "[From the system, not from the person] The work in your last answer could not be read whole, so the person does not see it as you wrote it:",
    droppedLines(dropped),
    ...(help ? [help] : []),
    `Write the same work again, whole and corrected, as one block opened with "${opening}", and nothing else: no words before it or after it. Change only what is said above. An id you do not have is left out with what needs it, never made up.`,
  ].join("\n"),
});
