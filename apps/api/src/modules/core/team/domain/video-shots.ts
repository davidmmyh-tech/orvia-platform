/**
 * The shots a scene of a video can be made as (docs/features/videos.md, One-shot videos): each is
 * one unbroken shot with one idea, chosen by its name and sent to the models in the same words
 * every time. A simple video for social is one scene with one of them. A shot says how the scene
 * opens (for a picture drawn for it) and what happens from its first moment to its last; what is
 * in the scene stays the scene's own line, and the light and colours the campaign's look's. Every
 * one keeps to the rules of every video (VIDEO_RULES): no people, a real place, the product whole
 * and in frame, its look unchanged. So the light, the setting or the camera moves, and the product
 * stays as solid as it is. Pure.
 */
import { CLIP_FALLBACK } from "./video-rules";

export interface VideoShotWords {
  /** What it is good for: told to the Team chat, which chooses. */
  fits: string;
  /** How a product scene's opening picture is framed for it: told to the image model as it is. */
  opens: string;
  /** One movement, from where it starts to where it ends: told to the video model as it is. */
  moves: string;
  /** Its camera stands still, so its last moment can sit close to its first: what a looping video may use. */
  loops: boolean;
}

export const VIDEO_SHOTS = {
  push: {
    fits: "any product; a launch, one clear message",
    opens: "Framed wide: the product whole, about a third of the frame's height, with calm space all around it.",
    moves: "The camera moves straight toward the subject at one slow, even speed. It starts wide, with space all around, and ends closer, the whole subject filling about two thirds of the frame. The background falls slowly out of focus behind it.",
    loops: false,
  },
  pull: {
    fits: "showing where a product belongs: a table, a room, a gift among others",
    opens: "Framed close: the product whole, about two thirds of the frame's height, its setting just visible around it.",
    moves: "The camera moves straight back from the subject at one slow, even speed. It starts close and ends wide, the subject still in the middle and more of the place that is already around it coming into view.",
    loops: false,
  },
  arc: {
    fits: "a product with a shape worth seeing: bottles, shoes, bags, devices",
    opens: "Framed from slightly to one side of the front, at the product's own height, with things near and far behind it for depth.",
    moves: "The camera moves sideways along a short, shallow curve in front of the subject, always facing it. Its front stays in view the whole time. The background slides slowly behind it, and light glides along its edges.",
    loops: false,
  },
  rise: {
    fits: "tall products and a proud first look: bottles, boxes, lamps",
    opens: "Seen from very low, at the height of the surface it stands on, the product whole and tall in the frame, the surface soft in the foreground.",
    moves: "The camera rises straight up at one slow, even speed. It starts at the height of the surface and ends a little above the middle of the subject, level with it. The whole subject stays in frame.",
    loops: false,
  },
  slide: {
    fits: "a set or a row of things, a shelf, a counter; calm and rich",
    opens: "Seen straight on, the product a little to one side, soft out-of-focus things low in the foreground at the frame's edges, never in front of it.",
    moves: "The camera slides sideways, level and slow. What is near passes faster than what is far, so the place has depth. The subject moves from one side of the frame toward the middle, whole and in clear view.",
    loops: false,
  },
  overhead: {
    fits: "food, a set laid out, a gift box, small things",
    opens: "Seen from directly above, laid out flat: the product in the middle, the things that go with it placed around it with space between them.",
    moves: "Seen from directly above. The camera turns slowly, a small part of a circle in one direction, while it comes down very slightly. Everything on the surface keeps its place, and the subject stays in the middle.",
    loops: false,
  },
  light: {
    fits: "glass, metal, jewellery, perfume, technology; premium",
    opens: "Seen straight on and centred, lit from one side, a bright edge on the near side and soft shadow on the other, on a dark or plain ground.",
    moves: "The camera is locked. One band of soft light travels slowly from one side to the other: it passes along the subject's edges and surface, shows its material, and leaves. The subject stands still, and its shadow turns slightly with the light.",
    loops: true,
  },
  steam: {
    fits: "hot food and drinks: coffee, tea, bread, soup",
    opens: "Framed close at table height, dark or plain behind so that rising steam shows, light from behind, thin steam just starting to rise.",
    moves: "The camera is locked. Thin steam rises from what is hot, curls once as the air moves it, and thins out in the light behind. Everything else is still.",
    loops: true,
  },
  cold: {
    fits: "cold drinks, ice cream, anything fresh or chilled",
    opens: "Framed close, light from behind, fine drops of water and a few pieces of ice on the surface around the product, a little cold mist low down.",
    moves: "The camera is locked. Small drops of water gather, join and slide down under their own weight. Cold mist drifts low across the surface, and a piece of ice settles once.",
    loops: true,
  },
  breeze: {
    fits: "skincare, fashion, fabric, home, natural products; soft",
    opens: "Beside a window, the shadow of leaves or a thin curtain falling across the wall and the surface, something soft such as linen or a leaf beside the product.",
    moves: "The camera is locked. A light breeze passes: the shadows of leaves sway across the wall and the surface, and what is soft lifts a little and comes to rest. The subject stands still.",
    loops: true,
  },
  settle: {
    fits: "an occasion, a gift, an offer to celebrate",
    opens: "Seen straight on and centred, a few small, light things that suit the occasion, such as petals, leaves or paper pieces, already in the air above and beside the product, others lying around it.",
    moves: "The camera is almost still. The small, light things already in the air fall slowly, turning as they go, and come to rest on the surface around the subject. They fall behind it and beside it, and it stays in clear view.",
    loops: false,
  },
  held: {
    fits: "everyday, honest, as a customer would film it; home and local businesses",
    opens: "As a quick phone video begins: at eye height, a little off centre, an ordinary tidy place in its own light, most of it in focus.",
    moves: "As filmed on a phone: a small, natural sway, smooth and gentle. The camera leans in a little toward the subject, then holds, and the focus settles on it.",
    loops: false,
  },
} as const satisfies Record<string, VideoShotWords>;

export type VideoShot = keyof typeof VIDEO_SHOTS;
export const VIDEO_SHOT_IDS = Object.keys(VIDEO_SHOTS) as VideoShot[];

/** The shot written or stored, or null when it is none of ours: the Videographer then decides how the scene moves. */
export const shotOf = (written: unknown): VideoShot | null => {
  const id = typeof written === "string" ? written.trim().toLowerCase() : "";
  return Object.hasOwn(VIDEO_SHOTS, id) ? (id as VideoShot) : null;
};

/** Said with a storyboard's shape: a scene's shot, and the simple video that is one scene. One line and fixed, as what it is said in. */
export const SHOT_SHAPE = `Any scene may also have "shot", how it is filmed as one unbroken shot with one movement: one of ${VIDEO_SHOT_IDS.map((id) => `"${id}" (${VIDEO_SHOTS[id].fits})`).join(", ")}. Choose the one that suits the product and the message, and only one the scene can hold: for a picture that already exists, steam, drops, falling pieces or soft fabric only where that picture shows them. In a video of several scenes, choose different ones. For a video that loops, choose among ${VIDEO_SHOT_IDS.filter((id) => VIDEO_SHOTS[id].loops)
  .map((id) => `"${id}"`)
  .join(", ")}. The scene's "line" then says only what is there, never the movement. A simple video for social is one scene with one shot: propose that unless the person or the goal needs more, and when they ask for different videos, a video each with another shot. Say the shot in plain words, never by its id.`;

/** A product scene's still, with the way its shot opens. */
export const shotStill = (still: string, shot: VideoShot | null): string => (shot === null ? still : `${still} The framing: ${VIDEO_SHOTS[shot].opens}`);

/** What a clip does: its shot in the same words each time, then what the Videographer wrote moves around the subject. With no shot, that alone. */
export const shotMovement = (line: string, shot: VideoShot | null): string =>
  shot === null ? line : [`One unbroken shot. ${VIDEO_SHOTS[shot].moves}`, ...(line === "" || line === CLIP_FALLBACK ? [] : [line])].join("\n");

/** Said to the Videographer of the scenes that have a shot, so its own words do not fight it. `word`: what a scene is called in its answer. Null: none has one. */
export function shotsNote(shots: ReadonlyArray<VideoShot | null>, word: "Clip" | "Scene"): string | null {
  const rows = shots.flatMap((shot, index) => (shot === null ? [] : [`${word} ${String(index + 1)}: ${word === "Scene" ? `It opens so: ${VIDEO_SHOTS[shot].opens} Then: ` : ""}${VIDEO_SHOTS[shot].moves}`]));
  if (rows.length === 0) return null;
  return `[The shots]\n${rows.join("\n")}\nThese were decided, and are added word for word to what you write. For ${word === "Clip" ? "such a clip" : "such a scene"}, the line of movement says only, in one short sentence, what else that is really in the picture moves a little, and names no camera move. ${word === "Scene" ? "Describe its still so that this shot can begin in it, and what moves in the shot is already there. " : ""}The product itself never moves.`;
}
