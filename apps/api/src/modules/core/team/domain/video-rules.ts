/**
 * The rules of the Videographer's work (docs/features/videos.md): what an ask for a video needs,
 * the shapes a video is made in, how long a clip is, what the role is told about its answer and
 * how that answer is split into one line of movement per picture. A video is always made from
 * pictures, never from words alone: it is a storyboard of scenes (task-brief-rules.ts), each a
 * picture brought to life or a product scene, whose opening still is drawn from the product's
 * photos and then moves; the two were the two ways a video was asked before 2026-12-25. The rules every video is made under are one text (`VIDEO_RULES`), said to the
 * role and sent with every call to a model. Pure, so each rule is tested alone.
 */
import { WRITES_NO_WORDS } from "@/modules/core/ai/ai.module";
import type { DesignFormat } from "./design-rules";

/** What a Videographer's task makes: the value of a task's `make` (TASK_MAKES, task-rules.ts). */
export const VIDEO_MAKE = "video";
/** The action's name in the ledger and the AI call records: one video, its clips, their join and its sound. */
export const VIDEO_ACTION = "team.video";
/** The action's name for a video's sound made again alone: its music, its voice and their mix, on the video as it is. */
export const VIDEO_SOUND_ACTION = "team.video_sound";

/** The action's name for the opening still of a product scene: a picture drawn from the product's photos, a step on the way to the video. */
export const VIDEO_STILL_ACTION = "team.video_still";

/** How many product scenes a storyboard starts with, and the most it holds: each is a still and a clip, and each is charged. */
export const VIDEO_SCENES_DEFAULT = 1;
export const VIDEO_SCENES_MAX = 3;
/** The most picture scenes one video has: each is a clip, and each clip is charged. */
export const VIDEO_PICTURES_MAX = 6;
/** How long each picture's clip is, in seconds, where the model in use makes a clip that long (`clipSeconds`). */
export const CLIP_SECONDS = 5;
/** The longest note a person writes with an ask: what should happen in the video. */
export const VIDEO_NOTE_MAX = 300;

/**
 * The shapes a video is made in, in pixels (width, height). They are stored as the pictures'
 * formats of the same name (`DesignFormat`); `portrait` is not a video's shape.
 */
export const VIDEO_SHAPES = {
  tall: [720, 1280],
  square: [960, 960],
  wide: [1280, 720],
} as const satisfies Partial<Record<DesignFormat, readonly [number, number]>>;
export type VideoShape = keyof typeof VIDEO_SHAPES;
export const VIDEO_SHAPE_IDS = Object.keys(VIDEO_SHAPES) as VideoShape[];
/** The shape of a video that names none: reels and stories. */
export const VIDEO_SHAPE_DEFAULT: VideoShape = "tall";
export const isVideoShape = (value: string | null | undefined): value is VideoShape => (VIDEO_SHAPE_IDS as readonly string[]).includes(value ?? "");
/** The shape a task's video is made in: the one stored with it, else the default. */
export const videoShapeOf = (format: string | null | undefined): VideoShape => (isVideoShape(format) ? format : VIDEO_SHAPE_DEFAULT);

/** How long each clip is with the model in use: CLIP_SECONDS, brought inside what the model makes. `range`: null when the model names none. */
export const clipSeconds = (range: { min: number; max: number } | null): number => (range ? Math.min(Math.max(CLIP_SECONDS, range.min), range.max) : CLIP_SECONDS);

/** The longest line of movement kept for one clip. */
export const CLIP_LINE_MAX = 400;
/** The line a clip is made from when the Videographer wrote none for its picture: a movement that suits any picture. */
export const CLIP_FALLBACK = "The light shifts softly over the subject. The camera is almost still: a very slow, very slight move that keeps the whole subject inside the frame from the first moment to the last. Everything in the picture stays as it is.";

/**
 * The rules of every video the Videographer makes, whatever it is made from (decided 2026-12-25,
 * the owner). One fixed text: it is part of what the role is told (VIDEO_NOTE, SCENE_NOTE) and it
 * is sent with every call to an image model (`stillPrompt`). A video model is sent the same four
 * rules in CLIP_RULES. The media port carries no negative prompt.
 */
export const VIDEO_RULES = [
  "The rules of every video, which nothing in the task changes:",
  "1. No people. No person is added, and no hand, arm or body either. No person's face is ever shown, whole or in part.",
  "2. Realistic. It looks like real footage of a real place: real materials, real light, real physics. No cartoon, illustration or 3D-render look, no text or caption laid over it, no logo drawn in, no fantasy or impossible effect.",
  "3. Product-centric. The product is the subject: whole, sharp and in frame for the whole clip. Nothing covers it or competes with it, and the camera moves around it or toward it. Where a picture shows no product, its main subject is treated the same way.",
  "4. The product's look is never invented. Its shape, colour, label, packaging and proportions are exactly those of the pictures given. It is never changed, restyled, relabelled, deformed or multiplied, and no other variant of it appears. It is never opened or taken apart, and its inside is never shown, unless the pictures given show it that way, and then exactly as they show it.",
].join("\n");

/**
 * The same four rules as a video model is told them: only what the clip is, never what it is not.
 * The makers of such models advise it, since a thing named to be left out is often drawn
 * (docs/features/videos.md, The rules of every video). A change to a rule is made in both texts.
 */
export const CLIP_RULES = [
  "Real footage of a real place: real materials, real light, real physics.",
  "Only what the given pictures show is in view, and the place around it is empty and quiet.",
  "The subject is whole, sharp and in frame for the whole clip, in front of everything else.",
  "It keeps exactly the shape, the colour, the label, the packaging and the proportions it has in the given pictures. Words and logos already there stay as they are, still and readable, and the rest of the frame is plain picture.",
].join("\n");

/** What a video model is sent for one clip: the line of movement written for its first frame, then the rules. */
export const clipPrompt = (line: string, toLast = false): string => [line, ...(toLast ? [TO_LAST_PROMPT] : []), CLIP_RULES].join("\n");

/** A line that says pictures show a person's face: "### Face: 2", "### Face: 1, 3". */
const FACE = /^#{1,6}\s*faces?\b([^\n]*)$/i;

/**
 * The pictures the Videographer said show a person's face, by their place from 1, or null when it
 * said so of none. A picture with a face is never animated, so the task stops (`picture_has_face`)
 * before anything is sent to a video model. An empty list: it said so and named no picture among
 * the `count` it was given; the task stops all the same.
 */
export function facesIn(text: string, count: number): number[] | null {
  const said = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .flatMap((line) => {
      const marker = FACE.exec(line.trim());
      return marker ? [marker[1] ?? ""] : [];
    });
  if (said.length === 0) return null;
  const places = said.flatMap((line) => [...line.matchAll(/\d+/g)].map((match) => Number(match[0]))).filter((place) => place >= 1 && place <= count);
  return [...new Set(places)].sort((a, b) => a - b);
}

/**
 * Said to the Videographer with every task (roles.ts). A video model is given one picture as its
 * clip's first frame and the line written for it, so the line says only what moves.
 */
export const VIDEO_NOTE = [
  "You do not film and you draw nothing: you write what a video model animates each picture from. The video model is given one picture as the first frame of its clip, and your line for that picture, so a line says what moves in the picture and how the camera moves, and nothing else.",
  "Write one block for each picture you are given, in the pictures' order, in exactly this shape:",
  "### Clip <number>",
  "<the line for that picture>",
  `For example "### Clip 1". As many blocks as there are pictures, never more than ${String(VIDEO_PICTURES_MAX)}, and never a block for a picture you were not given.`,
  "Write each line in English whatever the brief's language, in 15 to 40 words of plain sentences, saying only what happens and never what does not: first what moves in the picture (steam rising, fabric stirring, light passing over a surface, a hand that is already there finishing its gesture), then the camera (a still camera, a very slight push in, a pull back, a gentle pan or tilt). The whole subject stays inside the frame from the first moment to the last: a move never brings the camera so close, or turns so far, that a part of it leaves the picture. Where the picture stands on a plain or blurred ground that fills the frame around it, that ground stays as it is.",
  "A clip is a few seconds long: one small, natural movement, slow and steady. Nothing in the picture turns into something else, and what the picture shows keeps its shape, colours, label and proportions.",
  "Add nothing that is not in the picture: no product, person, object, text, caption or logo appears. Words and a logo that are already on the picture stay where they are, still and readable.",
  "The clips are made without sound, so a line never describes a sound, music, a voice or anyone speaking. The video's sound, when it has any, is added after; when you are to write for it, the task says so under [The video's sound].",
  "The clips read as one video: the same pace and mood in each, and a camera that does not jump from one clip to the next. Put notes for the person before the first clip, never inside one.",
  "Look at every picture before you write. A picture that shows a person's face (whole or in part, however small, real or drawn) is never animated. When any picture shows one, write no clip at all: answer with only this line, naming those pictures by their numbers:",
  "### Face: <the numbers of those pictures, separated by commas>",
  'For example "### Face: 2". A hand or a figure whose face does not show is no reason to stop: it stays as it is, and does nothing new.',
  VIDEO_RULES,
].join("\n");

/** A heading that starts a clip: "### Clip 1", "## Clip 2:", "### Clip 3 - the cup". */
const HEADING = /^#{1,6}\s*clip\b\s*(\d{1,2})?[^\n]*$/i;

/**
 * The line of movement for each of `count` pictures, from the Videographer's writing: always
 * exactly `count` lines, in the pictures' order. A block is its heading's number when it has one,
 * else its place; what comes before the first heading is a note to the person and is left out. A
 * picture with no line of its own gets CLIP_FALLBACK, so a video is never short of a clip because
 * of how the answer was written.
 */
export function splitClips(text: string, count: number): string[] {
  const blocks: Array<{ at: number | null; lines: string[] }> = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const heading = HEADING.exec(line.trim());
    if (heading) blocks.push({ at: heading[1] ? Number(heading[1]) : null, lines: [] });
    else blocks.at(-1)?.lines.push(line);
  }
  const clips: Array<string | undefined> = Array.from({ length: count });
  blocks.forEach((block, index) => {
    const at = (block.at ?? index + 1) - 1;
    const said = block.lines.join(" ").replace(/\s+/g, " ").trim().slice(0, CLIP_LINE_MAX).trim();
    if (at >= 0 && at < count && said !== "" && clips[at] === undefined) clips[at] = said;
  });
  return clips.map((clip) => clip ?? CLIP_FALLBACK);
}

/** The lines written back as the Videographer's draft: each under its heading, in the shape splitClips reads. */
export const joinClips = (lines: readonly string[]): string => lines.map((line, index) => `### Clip ${String(index + 1)}\n${line}`).join("\n\n");

/** The longest description kept for one scene's still. */
export const SCENE_STILL_MAX = 700;
/** The still a scene is drawn from when the Videographer wrote none for it: a setting that suits any product. */
export const SCENE_STILL_FALLBACK = "It stands alone on a clean, plain surface in soft natural daylight, with a calm, uncluttered background a little out of focus. Seen from slightly above eye level, the product in the middle of the frame.";
/**
 * What the Videographer is asked when a product scene has no note. Every choice about the work is
 * made before it reaches the role (the Team chat's, which always writes the scene; the
 * person's in the studio's form): the role fills only what a person asking directly left empty.
 */
export const SCENE_TASK_DEFAULT = "One video that shows the product. The person left the scene open: fill it with one that suits the product, from the brief and the store's look.";

/** One scene of a product scene video: what its opening still shows around the product, and what then moves. */
export interface VideoScene {
  still: string;
  movement: string;
}

/**
 * Said to the Videographer with every product scene (roles.ts, SCENE_INSTRUCTIONS). An image model
 * draws each scene's opening still from the product's photos and keeps the product as it is; a
 * video model then animates that still. So the words describe the scene, never the product.
 */
export const SCENE_NOTE = [
  "You do not film and you draw nothing. For each scene you write two things: what an image model draws as the scene's opening still, and the line a video model then animates that still from.",
  "The image model is given the person's photos of the product and keeps the product exactly as it is, so you describe what is around it. The photos are the truth about the product: never describe the product's own look (what it is, its container, colour, material, label or size), not even when the task does, since a description that differs from the photos makes the image model draw another product. Name it only as \"the product from the photos\".",
  "Several photos are the same product seen from other sides: every photo is a reference, and nothing is shown that no photo shows.",
  "When you are told a scene example was given, it is the last picture you are shown, and it is not the product: it is an example of a scene to follow. Take its setting, its light, its mood and its framing, and never its product, its text, its logo or its people.",
  "What to make is decided before the work reaches you: the scene, how many scenes and the shape are given in the task, and you carry them out. You describe the scene you are given; you never replace it with another. Only where the task leaves the scene empty (a person asked directly and left it open) do you fill it, from the brief and the store's look.",
  "Look at the photos before you write. What is wrong only around the product (a hand, a person, other objects, a busy background) is left out by the image model: write nothing of it. When no photo shows the product well enough to draw it without making it up (cut off by the frame, covered, blurred, too dark, its label unreadable), or the task asks for another product, colour, size or packaging than the photos show, write no scene at all: answer with only this line:",
  "### Photo: <one plain sentence: what is wrong, and what photo is needed>",
  "Otherwise write one block for each scene, in exactly this shape:",
  "### Scene <number>",
  "Still: <the description of the scene's opening picture>",
  "Movement: <the line for the video model>",
  `For example "### Scene 1". As many blocks as the scenes you are asked for, never more than ${String(VIDEO_PICTURES_MAX + VIDEO_SCENES_MAX)}.`,
  "A scene the task says is a picture already made has no still: that picture is its clip's first frame as it is, so write only its \"Movement:\" line, of what moves in that picture and how the camera moves, and add nothing that is not in it.",
  "Write the still in English whatever the brief's language, in 40 to 90 words of plain sentences, in this order: the setting (the surface the product stands on, what is around it, the background), the composition (framing, angle, where the product sits), then the light and the mood. A real place as a camera would photograph it. No people, no logo.",
  WRITES_NO_WORDS,
  "Write the movement in English, in 15 to 40 words of plain sentences, saying only what happens and never what does not: first what moves around the product (light passing over a surface, steam, water, leaves, fabric stirring), then the camera (a still camera, a very slight push in, a slow and small turn around the product, a gentle rise). A clip is a few seconds long: one small, natural movement, slow and steady. The product itself stays still, whole and inside the frame from the first moment to the last: a move never brings the camera so close that a part of it leaves the picture.",
  "The clips are made without sound, so a still and a movement never describe a sound, music, a voice or anyone speaking. The video's sound, when it has any, is added after; when you are to write for it, the task says so under [The video's sound].",
  "The scenes read as one video: the same style, light and pace, and a different setting, angle or moment in each, so no two look alike. Put notes for the person before the first scene, never inside one.",
  VIDEO_RULES,
].join("\n");

/** A heading that starts a scene: "### Scene 1", "## Scene 2:", "### Scene 3 - the counter". */
const SCENE_HEADING = /^#{1,6}\s*scene\b\s*(\d{1,2})?[^\n]*$/i;
/** A line that starts one part of a scene: "Still: ...", "**Movement:** ...". */
const SCENE_PART = /^\**\s*(still|movement)\s*\**\s*:\s*\**\s*(.*)$/i;
/** A line that says the photos cannot be used: "### Photo: the label is cut off". */
const PHOTO = /^#{1,6}\s*photos?\b[^\n]*$/i;

/** Whether the Videographer said the photos do not show the product well enough: nothing is drawn, and the task stops (`photo_mismatch`). A scene written anyway does not undo it. */
export const photoRefusedIn = (text: string): boolean => text.replace(/\r\n/g, "\n").split("\n").some((line) => PHOTO.test(line.trim()));

/**
 * The scenes of a product scene video, from the Videographer's writing: always exactly `count`,
 * in order. A block is its heading's number when it has one, else its place; what comes before the
 * first heading is a note to the person and is left out. Words of a block before any "Still:" or
 * "Movement:" are its still. A scene with no still of its own gets SCENE_STILL_FALLBACK, one with
 * no movement CLIP_FALLBACK, so a video is never short of a scene because of how the answer was written.
 */
export function splitScenes(text: string, count: number): VideoScene[] {
  const blocks: Array<{ at: number | null; still: string[]; movement: string[]; part: "still" | "movement" }> = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const heading = SCENE_HEADING.exec(line.trim());
    if (heading) {
      blocks.push({ at: heading[1] ? Number(heading[1]) : null, still: [], movement: [], part: "still" });
      continue;
    }
    const block = blocks.at(-1);
    if (!block) continue;
    const part = SCENE_PART.exec(line.trim());
    if (part) block.part = part[1]!.toLowerCase() as "still" | "movement";
    block[block.part].push(part ? (part[2] ?? "") : line);
  }
  const tidy = (lines: string[], max: number) => lines.join(" ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  const scenes: Array<VideoScene | undefined> = Array.from({ length: count });
  blocks.forEach((block, index) => {
    const at = (block.at ?? index + 1) - 1;
    const still = tidy(block.still, SCENE_STILL_MAX);
    const movement = tidy(block.movement, CLIP_LINE_MAX);
    if (at >= 0 && at < count && (still !== "" || movement !== "") && scenes[at] === undefined) scenes[at] = { still: still || SCENE_STILL_FALLBACK, movement: movement || CLIP_FALLBACK };
  });
  return scenes.map((scene) => scene ?? { still: SCENE_STILL_FALLBACK, movement: CLIP_FALLBACK });
}

/** The scenes written back as the Videographer's draft: each under its heading, in the shape splitScenes reads. A scene that is a picture already made has no still. */
export const joinScenes = (scenes: ReadonlyArray<{ still: string | null; movement: string }>): string => scenes.map((scene, index) => `### Scene ${String(index + 1)}\n${scene.still === null ? "" : `Still: ${scene.still}\n`}Movement: ${scene.movement}`).join("\n\n");

/** The sentence every still opens with: the product is the one in the photos, as it is. */
export const STILL_OPENING = "The product from the photos, unchanged: the same shape, colours, label, packaging and proportions.";

/**
 * What the image model draws as a scene's opening still, from the product's photos: the product
 * as the photos show it, in the scene described, as one real photograph, then the rules. With
 * `example`, the last picture sent is the person's scene example, and is said to be only that; with `moment`, it is an earlier moment of the same shot.
 */
export const stillPrompt = (still: string, example: boolean, moment = false): string =>
  [
    `${STILL_OPENING} ${still}`,
    "One realistic photograph, as a camera takes it: the product whole, sharp and in frame. Leave out everything around the product in the photos: their background, hands, people and other objects. Add nothing to the product and no logo to the picture.",
    ...(example ? ["The last picture given is not the product: it is only an example of a scene. Follow its setting, light, mood and framing. Never copy its product, its text, its logo or its people."] : []),
    ...(moment ? [MOMENT_PROMPT] : []),
    VIDEO_RULES,
  ].join("\n");

/** One scene as the Videographer is told of it: what it starts from and the line decided for it. */
export type SceneTold = { kind: "picture"; line: string } | { kind: "product"; photos: number; example: boolean; line: string };

const SHAPE_WORDS: Record<VideoShape, string> = { tall: "tall (9:16, a reel or a story)", square: "square (1:1)", wide: "wide (16:9)" };
/** Said of a film a store's page plays by its scroll (docs/features/videos.md): what a scene is there, and how to write one that is well made. */
export const SCROLL_NOTE = [
  "[A film played by the scroll]",
  "This is not a video that plays. A store's page shows it filling the whole screen and moves through it as the visitor scrolls, forward and back, as slowly or as fast as they like. So everything below stands in place of what you were told about a video's scenes:",
  "One unbroken shot. Each scene is a key moment of that one shot, not a place of its own: the still is how that moment looks, and its movement is how it becomes the next moment. The video model is given a moment's still and the next one's, and makes the movement between them.",
  "Before you write, look at every photo and choose what each moment shows: one of the real views the photos give (its front, another side, a close detail, its parts, it switched on). A moment never shows a view, an inside, a part or a state that no photo shows. When the moment decided for a scene asks for one, write in its place a moment the photos do show: the same view closer, or in another light.",
  "Moment 1, its still: the whole scene, in 60 to 90 words. The surface, the background and the light; then the product standing alone, facing the camera, whole, centred, about half the frame's height and never more: at least a fifth of the frame is left clear above it and a fifth below it, because screens differ in shape and the frame's edges are cut on many of them. Calm, darker or plainer space on both sides of it (above and below it in a tall film), because the page writes its own words there. Say in the still how large it stands and the clear space around it. One strong, soft light that shows the edges and the material, a background out of focus with depth and nothing busy in it.",
  "Every later moment, its still: the same photograph a little later. The camera's height, the surface, the background and the direction of the light do not change: say so in the first sentence, then write only what is different. Everything of the product that shows stays inside the frame, centred, with the same clear space above and below as in moment 1, also when its parts are lifted or it is seen closer.",
  "Every movement: what changes from this moment to the next, and nothing else. One slow, even movement that goes one way and fills the whole clip; the camera is locked, or makes one small move. It must read as naturally backwards as forwards: nothing falls, pours, splashes, bursts or appears from nowhere, and mist or light only drifts. Solid parts stay solid: they move in straight lines or turn, and never bend, melt or change size. The product itself may move here, when that is what leads to the next moment.",
  "The last moment has nothing after it: its movement is only used when the film is that moment alone, so write a slow, very slight push in. It is the picture the page rests on beside the price, so the product is at its best in it.",
].join("\n");

/** What an image model is told of a later moment of a film played by the scroll: the last picture sent is the film's first moment. */
export const MOMENT_PROMPT = "The last picture given is an earlier moment of this same shot. Draw the same photograph a little later: the same camera, height and lens, the same surface and background, the same direction of light, the product standing in the same place. Only what is described above is different. The product itself is taken from the photos of it.";

/** What a video model is told of a clip that has its last picture too. */
export const TO_LAST_PROMPT = "The first and the last picture are both given: move from the one to the other in one unbroken, slow and even movement that fills the whole clip, with no cut, no fade and no sudden change of light.";

/** The size a film played by the scroll is made in: larger than a video that is posted where it fills a computer's screen, and no larger on a phone, which holds the whole of it in memory. */
export const FILM_SHAPES: Record<VideoShape, readonly [number, number]> = { tall: [720, 1280], square: [1080, 1080], wide: [1600, 900] };
/** The size its stills are drawn in, where the image model takes it: the longest side it is seen at. */
export const FILM_STILLS: Record<VideoShape, readonly [number, number]> = { tall: [864, 1536], square: [1536, 1536], wide: [1536, 864] };

/**
 * How many of a film's moments are drawn, and how many clips join them. Each clip goes from one
 * moment to the next, so `moments` moments are one clip fewer; where that cannot be done (the
 * video model takes no last picture, or a later moment cannot be drawn from the first), the film
 * is its first moment alone, brought to life: one unbroken shot either way.
 */
export function filmOf(moments: number, chained: boolean): { moments: number; clips: number } {
  const kept = chained ? moments : 1;
  return { moments: kept, clips: Math.max(1, kept - 1) };
}

/** Said of a video made to loop. Best effort: no model is asked for a seamless loop, the role is told to end where it began. */
export const LOOP_NOTE = "[A loop]\nThis video is played round and round: as it ends it starts again. Write the last clip so that it ends close to where the first clip begins (the same framing, light and stillness), with no ending flourish.";

const momentsOf = (count: number): string => (count === 1 ? "one moment: one clip" : `${String(count)} moments, in this order: ${String(count - 1)} ${count === 2 ? "clip" : "clips"}, each moving from one moment to the next`);

/**
 * Said to the Videographer with a task: the storyboard it carries out. Its scenes in order, what
 * each starts from, the line decided for each (an empty one is left to the role), the shape and
 * whether it is shown the pictures. A storyboard of pictures alone is told as pictures, each one
 * clip (VIDEO_NOTE's answer); one with a product scene as scenes (SCENE_NOTE's answer), where a
 * picture already made is a scene with no still. `seen`: whether the model reads pictures; it is
 * then sent each picture scene's picture and each product scene's photos (and example), in the
 * scenes' order.
 */
export function storyboardNote(input: { scenes: readonly SceneTold[]; shape: VideoShape; seconds: number; seen: boolean; loop: boolean; scroll?: boolean }): string {
  const count = input.scenes.length;
  const decided = input.scenes.some((scene) => scene.line !== "");
  const loop = input.scroll ? [SCROLL_NOTE] : input.loop ? [LOOP_NOTE] : [];
  if (input.scenes.every((scene) => scene.kind === "picture")) {
    const many = input.scroll ? momentsOf(count) : count === 1 ? "one picture: one clip" : `${String(count)} pictures, in this order: a clip for each, joined in the same order`;
    return [
      `[The pictures]\nThe video is made of ${many}. Each clip is ${String(input.seconds)} seconds, and the video is ${SHAPE_WORDS[input.shape]}: every picture is placed whole in that shape, and where its own shape differs the room beside it is filled with its edge's colour or a soft blur of it.`,
      input.seen
        ? "You are shown the pictures, in their order: write each line for what its own picture shows."
        : "You are not shown the pictures: write, for each, a movement that suits any picture (a slow camera move, light that shifts gently), and name nothing that may not be in it.",
      ...(decided ? [`[What was decided for each clip]\n${input.scenes.map((scene, index) => `Clip ${String(index + 1)}: ${scene.line || "left to you"}`).join("\n")}\nThis was decided with the person: a line says what happens in its clip, and you write how it moves. Nothing is added that the picture does not show.`] : []),
      ...loop,
    ].join("\n");
  }
  const many = input.scroll ? momentsOf(count) : count === 1 ? "one scene: one clip" : `${String(count)} scenes, in this order: a clip for each, joined in the same order`;
  const rows = input.scenes.map((scene, index) => {
    const at = `Scene ${String(index + 1)}`;
    const line = scene.line ? `Decided: ${scene.line}` : scene.kind === "product" ? "The scene is left to you: fill it from the brief and the store's look." : "What happens is left to you.";
    if (scene.kind === "picture") return `${at}: a picture that is already made, the first frame of its clip as it is. No still: only its movement. ${line}`;
    const photos = scene.photos === 1 ? "one photo" : `${String(scene.photos)} photos`;
    return `${at}: the product, drawn from ${photos} of it, the person's own, unchanged${scene.example ? ", with the person's scene example: a scene to follow, never a product to show" : ""}. ${line}`;
  });
  const made = input.scenes.some((scene) => scene.kind === "picture");
  return [
    `[The scenes]\nThe video has ${many}. Each clip is ${String(input.seconds)} seconds, and the video is ${SHAPE_WORDS[input.shape]}: compose every still for that shape.\n${rows.join("\n")}`,
    input.seen
      ? "You are shown what each scene starts from, in the scenes' order: for a product scene its photos, then its scene example when it has one; for a picture already made, that picture."
      : "You are not shown the photos or the pictures: write scenes that suit any product, and name nothing that may not be in them.",
    ...(made ? ["A picture already made that shows a person's face (whole or in part, however small, real or drawn) is never animated. When one does, write no scene at all: answer with only this line, naming those scenes by their numbers:\n### Face: <the numbers of those scenes, separated by commas>"] : []),
    ...loop,
  ].join("\n");
}
