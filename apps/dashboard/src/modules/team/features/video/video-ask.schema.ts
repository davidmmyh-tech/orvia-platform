/**
 * The rules of asking the Videographer for a video (videos.md, The ask): a storyboard, as the API
 * takes it (`AskVideoDto`). Its bounds and what makes it unaskable are in `shared/brief.ts`, which
 * mirrors the API's `task-brief-rules.ts`; here, what the form opens with and how it is sent. Pure.
 */
import { defaultSound, EMPTY_STORYBOARD, soundToSend, type Storyboard, videoOnToSend, type VideoShape } from "../../shared/brief";
import type { AskVideo } from "../../shared/video.service";

export { moved } from "../../shared/brief";

export const VIDEO_ASK_DEFAULTS: Storyboard = EMPTY_STORYBOARD;

/** The storyboard as the API takes it: an empty note and an empty line are left out, and a scene sends only what its kind has. */
export const toAskVideo = ({ shape, loop, scroll, note, scenes, sound, on }: Storyboard): AskVideo => ({
  shape,
  loop,
  ...(scroll ? { scroll } : {}),
  ...(note?.trim() ? { note: note.trim() } : {}),
  scenes: scenes.map((scene) =>
    scene.kind === "product"
      ? { kind: "product", photos: scene.photos ?? [], ...(scene.line?.trim() ? { line: scene.line.trim() } : {}), ...(scene.example ? { example: scene.example } : {}), ...(scene.shot && !scroll ? { shot: scene.shot } : {}) }
      : { kind: "picture", fileId: scene.fileId ?? null, ...(scene.line?.trim() ? { line: scene.line.trim() } : {}), ...(scene.shot && !scroll ? { shot: scene.shot } : {}) },
  ),
  sound: soundToSend({ loop, sound }),
  on: videoOnToSend({ loop, on }),
});

/** What a store's template asks a film for in one of its places (its `VideoPlan`): the shape, whether the scroll plays it, its moments and a note. */
export interface PlacePlan {
  shape: VideoShape;
  scroll?: boolean;
  scenes: readonly string[];
  note: string;
}

/** The storyboard a place's plan opens the form with: the template's own words, the product's photos left for the person to add. */
export const plannedBoard = (plan: PlacePlan): Storyboard => ({
  shape: plan.shape,
  loop: false,
  ...(plan.scroll ? { scroll: true } : {}),
  note: plan.note,
  scenes: plan.scenes.map((line) => ({ kind: "product", photos: [], line, example: null })),
  sound: defaultSound(true),
  on: { logo: false },
});

/**
 * The shape that suits a place of given proportions (width to height), for a video asked from
 * where it will be shown: wider than tall is `wide`, taller is `tall`, equal is `square`. A place
 * that names none gets the form's default.
 */
export const shapeFor = (ratio: readonly [number, number] | undefined): VideoShape =>
  !ratio ? VIDEO_ASK_DEFAULTS.shape : ratio[0] > ratio[1] ? "wide" : ratio[0] < ratio[1] ? "tall" : "square";
