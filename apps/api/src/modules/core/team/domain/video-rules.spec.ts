import { VIDEO_CLIPS_MAX } from "@/modules/core/ai/ai.module";
import { DESIGN_FORMAT_IDS } from "./design-rules";
import { taskRequest, TASK_MAKES } from "./task-rules";
import { instructionsOf, ROLES } from "./roles";
import { filmOf, FILM_SHAPES, MOMENT_PROMPT, SCROLL_NOTE, TO_LAST_PROMPT } from "./video-rules";
import { clipPrompt, facesIn, joinScenes, photoRefusedIn, SCENE_NOTE, SCENE_STILL_FALLBACK, SCENE_STILL_MAX, SCENE_TASK_DEFAULT, splitScenes, STILL_OPENING, stillPrompt, storyboardNote, LOOP_NOTE, VIDEO_RULES, VIDEO_SCENES_DEFAULT, VIDEO_SCENES_MAX, VIDEO_STILL_ACTION } from "./video-rules";
import { CLIP_RULES, CLIP_FALLBACK, CLIP_LINE_MAX, CLIP_SECONDS, clipSeconds, isVideoShape, joinClips, splitClips, VIDEO_ACTION, VIDEO_MAKE, VIDEO_NOTE, VIDEO_NOTE_MAX, VIDEO_PICTURES_MAX, VIDEO_SHAPE_DEFAULT, VIDEO_SHAPE_IDS, VIDEO_SHAPES, videoShapeOf } from "./video-rules";

describe("what a video is", () => {
  it("is made of 1 to 6 pictures, 5 seconds each, within what one join takes", () => {
    expect(VIDEO_PICTURES_MAX).toBe(6);
    expect(VIDEO_PICTURES_MAX).toBeLessThanOrEqual(VIDEO_CLIPS_MAX);
    expect(CLIP_SECONDS).toBe(5);
    expect(VIDEO_NOTE_MAX).toBe(300);
    expect(VIDEO_ACTION).toBe("team.video");
    expect(TASK_MAKES).toEqual(["shots", "model3d", VIDEO_MAKE]);
  });

  it("has three shapes, stored as the pictures' formats of the same name; tall is the default and portrait is none of them", () => {
    expect(VIDEO_SHAPES).toEqual({ tall: [720, 1280], square: [960, 960], wide: [1280, 720] });
    expect(VIDEO_SHAPE_DEFAULT).toBe("tall");
    for (const id of VIDEO_SHAPE_IDS) expect(DESIGN_FORMAT_IDS).toContain(id);
    expect(isVideoShape("portrait")).toBe(false);
    expect(isVideoShape("wide")).toBe(true);
    expect(isVideoShape(null)).toBe(false);
    // A plan's video names no shape: it is made in the default one.
    expect(videoShapeOf(null)).toBe("tall");
    expect(videoShapeOf("portrait")).toBe("tall");
    expect(videoShapeOf("square")).toBe("square");
    // Every side is even: a video's size must be.
    for (const [width, height] of Object.values(VIDEO_SHAPES)) expect([width % 2, height % 2]).toEqual([0, 0]);
  });

  it("each clip is 5 seconds, brought inside what the model in use makes", () => {
    expect(clipSeconds(null)).toBe(5);
    expect(clipSeconds({ min: 5, max: 15 })).toBe(5);
    expect(clipSeconds({ min: 6, max: 10 })).toBe(6);
    expect(clipSeconds({ min: 2, max: 4 })).toBe(4);
  });
});

describe("the Videographer's answer", () => {
  it("is told the shape of its answer, that nothing is added to a picture and that a clip has no sound of its own", () => {
    expect(VIDEO_NOTE).toContain("### Clip <number>");
    expect(VIDEO_NOTE).toContain("what moves in the picture and how the camera moves");
    expect(VIDEO_NOTE).toContain("no product, person, object, text, caption or logo appears");
    expect(VIDEO_NOTE).toContain("a line never describes a sound, music, a voice or anyone speaking");
    expect(SCENE_NOTE).toContain("a still and a movement never describe a sound, music, a voice or anyone speaking");
    // The sound is added after, and it is told when it writes for it.
    for (const note of [VIDEO_NOTE, SCENE_NOTE]) expect(note).toContain("when you are to write for it, the task says so under [The video's sound]");
  });

  it("is split into one line per picture, in the pictures' order; a note before the first clip is left out", () => {
    const text = "A note for you: three calm clips.\n\n### Clip 1\nSteam rises from the cup.\nThe camera pushes in slowly.\n\n## Clip 2: the counter\nLight passes over the marble. A still camera.\n\n### Clip 3\nThe camera pulls back.";
    expect(splitClips(text, 3)).toEqual(["Steam rises from the cup. The camera pushes in slowly.", "Light passes over the marble. A still camera.", "The camera pulls back."]);
  });

  it("always gives exactly as many lines as there are pictures: a missing one falls back to a movement that suits any picture, an extra one is dropped", () => {
    expect(splitClips("### Clip 1\nSteam rises.", 3)).toEqual(["Steam rises.", CLIP_FALLBACK, CLIP_FALLBACK]);
    expect(splitClips("### Clip 1\nOne.\n### Clip 2\nTwo.\n### Clip 3\nThree.", 2)).toEqual(["One.", "Two."]);
    // No heading at all, an empty answer, an empty block: every picture still moves.
    expect(splitClips("The camera moves over everything.", 2)).toEqual([CLIP_FALLBACK, CLIP_FALLBACK]);
    expect(splitClips("", 1)).toEqual([CLIP_FALLBACK]);
    expect(splitClips("### Clip 1\n\n### Clip 2\nTwo.", 2)).toEqual([CLIP_FALLBACK, "Two."]);
    expect(splitClips("anything", 0)).toEqual([]);
  });

  it("a block is its heading's number, else its place; the first line for a picture wins and a long one is cut", () => {
    expect(splitClips("### Clip 2\nTwo.\n### Clip 1\nOne.", 2)).toEqual(["One.", "Two."]);
    expect(splitClips("### Clip\nFirst.\n### Clip\nSecond.", 2)).toEqual(["First.", "Second."]);
    expect(splitClips("### Clip 1\nOne.\n### Clip 1\nAgain.", 2)).toEqual(["One.", CLIP_FALLBACK]);
    expect(splitClips("### Clip 9\nNine.", 2)).toEqual([CLIP_FALLBACK, CLIP_FALLBACK]);
    expect(splitClips(`### Clip 1\n${"word ".repeat(200)}`, 1)[0]!.length).toBeLessThanOrEqual(CLIP_LINE_MAX);
    expect(splitClips("### Clip 1\r\nOne.\r\n### Clip 2\r\nTwo.", 2)).toEqual(["One.", "Two."]);
  });

  it("is written back in the shape it is read in", () => {
    const lines = ["Steam rises.", "The camera pulls back."];
    expect(joinClips(lines)).toBe("### Clip 1\nSteam rises.\n\n### Clip 2\nThe camera pulls back.");
    expect(splitClips(joinClips(lines), 2)).toEqual(lines);
  });
});

describe("what the Videographer is asked", () => {
  it("is told how many pictures, how long each clip is and the shape, and whether it is shown them", () => {
    const pictures = (count: number, line = "") => Array.from({ length: count }, () => ({ kind: "picture" as const, line }));
    const seen = storyboardNote({ scenes: pictures(3), shape: "tall", seconds: 5, seen: true, loop: false });
    expect(seen).toContain("3 pictures, in this order");
    expect(seen).toContain("Each clip is 5 seconds");
    expect(seen).toContain("tall (9:16");
    expect(seen).toContain("You are shown the pictures");
    // Nothing was decided for a clip: nothing is said of it, and no loop is asked for.
    expect(seen).not.toContain("[What was decided for each clip]");
    expect(seen).not.toContain("[A loop]");
    const blind = storyboardNote({ scenes: pictures(1), shape: "wide", seconds: 6, seen: false, loop: false });
    expect(blind).toContain("one picture: one clip");
    expect(blind).toContain("wide (16:9)");
    expect(blind).toContain("You are not shown the pictures");
  });

  it("is told what was decided for each clip, and that a video loops", () => {
    const note = storyboardNote({ scenes: [{ kind: "picture", line: "The steam rises" }, { kind: "picture", line: "" }], shape: "square", seconds: 5, seen: true, loop: true });
    expect(note).toContain("[What was decided for each clip]\nClip 1: The steam rises\nClip 2: left to you");
    expect(note).toContain("you write how it moves");
    expect(note.endsWith(LOOP_NOTE)).toBe(true);
    expect(LOOP_NOTE).toContain("ends close to where the first clip begins");
  });

  it("the pictures come before the task, and a video asked with no note still has a task", () => {
    const video = storyboardNote({ scenes: [{ kind: "picture", line: "" }, { kind: "picture", line: "" }], shape: "square", seconds: 5, seen: true, loop: false });
    expect(taskRequest({ goal: null, summary: "", what: "", products: [], startFrom: null, video }).content).toBe(`${video}\n\n[Your task]\nOne video from the pictures.`);
    expect(taskRequest({ goal: null, summary: "", what: "Slow and calm", products: [], startFrom: null, video, redo: { draft: "### Clip 1\nOld.", note: "Faster" } }).content).toBe(
      `${video}\n\n[Your task]\nSlow and calm\n\n[Your last draft]\n### Clip 1\nOld.\n\n[Changes asked for: write the whole draft again with them]\nFaster`,
    );
  });
});

describe("the rules of every video", () => {
  it("are one text: no people's faces, realistic, product-centric, and a product's look never invented", () => {
    expect(VIDEO_RULES).toContain("1. No people. No person is added, and no hand, arm or body either. No person's face is ever shown");
    expect(VIDEO_RULES).toContain("2. Realistic.");
    expect(VIDEO_RULES).toContain("No cartoon, illustration or 3D-render look, no text or caption laid over it, no logo drawn in, no fantasy or impossible effect");
    expect(VIDEO_RULES).toContain("3. Product-centric. The product is the subject: whole, sharp and in frame for the whole clip");
    expect(VIDEO_RULES).toContain("4. The product's look is never invented.");
    expect(VIDEO_RULES).toContain("never changed, restyled, relabelled, deformed or multiplied");
    expect(VIDEO_RULES).toContain("never opened or taken apart, and its inside is never shown, unless the pictures given show it that way");
  });

  it("are said to the role for both kinds of video, and sent with every clip and every still", () => {
    expect(VIDEO_NOTE).toContain(VIDEO_RULES);
    expect(SCENE_NOTE).toContain(VIDEO_RULES);
    expect(ROLES.video.instructions).toContain(VIDEO_RULES);
    expect(instructionsOf("video", "scene")).toContain(VIDEO_RULES);
    expect(instructionsOf("video", "video")).toBe(ROLES.video.instructions);
    expect(clipPrompt("Steam rises.")).toBe(`Steam rises.\n${CLIP_RULES}`);
    // A video model is told what the clip is, never what it is not.
    expect(CLIP_RULES).not.toMatch(/\b(no|not|never|nothing|without|don't)\b/i);
    expect(stillPrompt("On a counter.", false)).toContain(VIDEO_RULES);
    expect(VIDEO_STILL_ACTION).toBe("team.video_still");
  });

  it("a picture that shows a person's face is said so in a marker the code reads, with the pictures' numbers", () => {
    expect(VIDEO_NOTE).toContain("### Face: <the numbers of those pictures, separated by commas>");
    expect(facesIn("### Clip 1\nSteam rises.", 2)).toBeNull();
    expect(facesIn("A face is a fine thing to see.", 2)).toBeNull();
    expect(facesIn("### Face: 2", 3)).toEqual([2]);
    expect(facesIn("Sorry.\r\n## Faces: 3, 1 and 3\r\n", 3)).toEqual([1, 3]);
    // A number that is no picture's is left out; said of none it could name, it is still said.
    expect(facesIn("### Face: 2, 7", 2)).toEqual([2]);
    expect(facesIn("### Face", 2)).toEqual([]);
    // Said beside clips written anyway: the marker wins.
    expect(facesIn("### Clip 1\nSteam.\n### Face: 1", 1)).toEqual([1]);
  });
});

describe("a product scene", () => {
  it("the Videographer is handed the decisions and writes a still and a movement per scene; it never describes the product, and stops on photos that do not show it", () => {
    expect(SCENE_NOTE).toContain("### Scene <number>\nStill: <the description of the scene's opening picture>\nMovement: <the line for the video model>");
    expect(SCENE_NOTE).toContain("never describe the product's own look");
    expect(SCENE_NOTE).toContain("### Photo: <one plain sentence: what is wrong, and what photo is needed>");
    expect(SCENE_NOTE).toContain("never its product, its text, its logo or its people");
    // Every choice about the work is made before it reaches the role.
    expect(SCENE_NOTE).toContain("What to make is decided before the work reaches you");
    expect(SCENE_NOTE).toContain("you never replace it with another");
    expect(SCENE_NOTE).not.toMatch(/\bchoose\b/i);
    expect(SCENE_TASK_DEFAULT).toContain("The person left the scene open");
    expect(instructionsOf("video", "scene")).toContain("Here you make a product scene");
    expect(instructionsOf("video", "scene")).toContain(SCENE_NOTE);
  });

  it("is split into exactly as many scenes as asked, each with its still and its movement", () => {
    const text = "A note for you.\n\n### Scene 1\nStill: On a marble counter by a window.\nSoft morning light.\nMovement: Light passes over the counter. A slow push in.\n\n## Scene 2: the shelf\n**Still:** On an oak shelf.\n**Movement:** A still camera.";
    expect(splitScenes(text, 2)).toEqual([
      { still: "On a marble counter by a window. Soft morning light.", movement: "Light passes over the counter. A slow push in." },
      { still: "On an oak shelf.", movement: "A still camera." },
    ]);
    // A scene left out, a part left out, no heading, nothing: there is always a scene to draw and to move.
    const plain = { still: SCENE_STILL_FALLBACK, movement: CLIP_FALLBACK };
    expect(splitScenes("### Scene 1\nStill: On a counter.", 2)).toEqual([{ still: "On a counter.", movement: CLIP_FALLBACK }, plain]);
    expect(splitScenes("### Scene 1\nMovement: A slow turn.", 1)).toEqual([{ still: SCENE_STILL_FALLBACK, movement: "A slow turn." }]);
    expect(splitScenes("### Scene 1\nOn a counter, with no label for the part.\nMovement: A slow turn.", 1)).toEqual([{ still: "On a counter, with no label for the part.", movement: "A slow turn." }]);
    expect(splitScenes("The product stands on a counter.", 2)).toEqual([plain, plain]);
    expect(splitScenes("", 1)).toEqual([plain]);
    expect(splitScenes("### Scene 1\n\n### Scene 2\nStill: Two.", 2)).toEqual([plain, { still: "Two.", movement: CLIP_FALLBACK }]);
    // Its heading's number, else its place; the first one wins; an extra one is dropped; long parts are cut.
    expect(splitScenes("### Scene 2\nStill: Two.\n### Scene 1\nStill: One.", 2).map((scene) => scene.still)).toEqual(["One.", "Two."]);
    expect(splitScenes("### Scene\nStill: A.\n### Scene\nStill: B.\n### Scene\nStill: C.", 2).map((scene) => scene.still)).toEqual(["A.", "B."]);
    expect(splitScenes("### Scene 1\nStill: A.\n### Scene 1\nStill: B.", 1)[0]!.still).toBe("A.");
    const long = splitScenes(`### Scene 1\nStill: ${"word ".repeat(300)}\nMovement: ${"move ".repeat(200)}`, 1)[0]!;
    expect(long.still.length).toBeLessThanOrEqual(SCENE_STILL_MAX);
    expect(long.movement.length).toBeLessThanOrEqual(CLIP_LINE_MAX);
    expect(splitScenes("anything", 0)).toEqual([]);
  });

  it("is written back in the shape it is read in", () => {
    const scenes = [{ still: "On a counter.", movement: "A slow push in." }, { still: "On a shelf.", movement: "A still camera." }];
    expect(joinScenes(scenes)).toBe("### Scene 1\nStill: On a counter.\nMovement: A slow push in.\n\n### Scene 2\nStill: On a shelf.\nMovement: A still camera.");
    expect(splitScenes(joinScenes(scenes), 2)).toEqual(scenes);
    // A scene that is a picture already made has no still: only its movement is written, and read back.
    const mixed = joinScenes([{ still: null, movement: "The light passes." }, scenes[0]!]);
    expect(mixed).toBe("### Scene 1\nMovement: The light passes.\n\n### Scene 2\nStill: On a counter.\nMovement: A slow push in.");
    expect(splitScenes(mixed, 2).map((scene) => scene.movement)).toEqual(["The light passes.", "A slow push in."]);
  });

  describe("a film played by the scroll (videos.md)", () => {
    const told = (count: number) => storyboardNote({ scenes: Array.from({ length: count }, () => ({ kind: "product" as const, photos: 3, example: false, line: "" })), shape: "wide", seconds: 5, seen: true, loop: false, scroll: true });

    it("is one shot: a clip between each two moments, or the first moment alone where they cannot be joined", () => {
      expect(filmOf(3, true)).toEqual({ moments: 3, clips: 2 });
      expect(filmOf(2, true)).toEqual({ moments: 2, clips: 1 });
      expect(filmOf(1, true)).toEqual({ moments: 1, clips: 1 });
      expect(filmOf(3, false)).toEqual({ moments: 1, clips: 1 });
    });

    it("tells the Videographer what a moment is, how to write one, and that only what the photos show is shown", () => {
      const note = told(3);
      expect(note).toContain("3 moments, in this order: 2 clips, each moving from one moment to the next");
      expect(note.endsWith(SCROLL_NOTE)).toBe(true);
      expect(note).not.toContain(LOOP_NOTE);
      for (const said of ["One unbroken shot", "A moment never shows a view, an inside, a part or a state that no photo shows", "The camera's height, the surface, the background and the direction of the light do not change", "It must read as naturally backwards as forwards", "darker or plainer space on both sides", "centred, about half the frame's height and never more"]) expect(SCROLL_NOTE).toContain(said);
      expect(told(2)).toContain("2 moments, in this order: 1 clip, each");
      expect(told(1)).toContain("one moment: one clip");
    });

    it("draws a later moment as the first one a little later, and asks for a clip that ends on the next, under the rules of every video", () => {
      const later = stillPrompt("The same photograph, its parts apart.", false, true);
      expect(later).toContain(MOMENT_PROMPT);
      expect(later.endsWith(VIDEO_RULES)).toBe(true);
      expect(stillPrompt("The product alone.", false)).not.toContain(MOMENT_PROMPT);
      expect(clipPrompt("The parts rise slowly.", true)).toBe(`The parts rise slowly.\n${TO_LAST_PROMPT}\n${CLIP_RULES}`);
      for (const [width, height] of Object.values(FILM_SHAPES)) expect([width % 2, height % 2]).toEqual([0, 0]);
    });
  });

  it("photos that do not show the product well are said so in a marker, and nothing is drawn", () => {
    expect(photoRefusedIn("### Photo: the label is cut off by the frame; send one that shows the whole bottle.")).toBe(true);
    expect(photoRefusedIn("Note.\r\n## Photos: too dark.\r\n### Scene 1\nStill: On a counter.")).toBe(true);
    expect(photoRefusedIn("### Scene 1\nStill: A photo frame stands beside it.\nMovement: A slow push in.")).toBe(false);
  });

  it("a still is the product from the photos, unchanged, in the scene, as one real photograph with no people; a scene example is only that", () => {
    const plain = stillPrompt("On a marble counter.", false);
    expect(plain.startsWith(`${STILL_OPENING} On a marble counter.`)).toBe(true);
    expect(STILL_OPENING).toBe("The product from the photos, unchanged: the same shape, colours, label, packaging and proportions.");
    expect(plain).toContain("One realistic photograph");
    expect(plain).toContain("hands, people and other objects");
    expect(plain).not.toContain("example of a scene");
    const followed = stillPrompt("On a marble counter.", true);
    expect(followed).toContain("The last picture given is not the product: it is only an example of a scene. Follow its setting, light, mood and framing. Never copy its product, its text, its logo or its people.");
    expect(followed.endsWith(VIDEO_RULES)).toBe(true);
  });

  it("the Videographer is told each scene, what it starts from and what was decided for it; a picture already made has no still and stops on a face", () => {
    expect([VIDEO_SCENES_DEFAULT, VIDEO_SCENES_MAX]).toEqual([1, 3]);
    const seen = storyboardNote({ scenes: [{ kind: "product", photos: 2, example: true, line: "On a marble counter at dawn" }, { kind: "picture", line: "The cup is lifted" }, { kind: "product", photos: 1, example: false, line: "" }], shape: "wide", seconds: 5, seen: true, loop: false });
    expect(seen).toContain("3 scenes, in this order");
    expect(seen).toContain("wide (16:9)");
    expect(seen).toContain("Scene 1: the product, drawn from 2 photos of it, the person's own, unchanged, with the person's scene example: a scene to follow, never a product to show. Decided: On a marble counter at dawn");
    expect(seen).toContain("Scene 2: a picture that is already made, the first frame of its clip as it is. No still: only its movement. Decided: The cup is lifted");
    expect(seen).toContain("Scene 3: the product, drawn from one photo of it, the person's own, unchanged. The scene is left to you");
    expect(seen).toContain("### Face: <the numbers of those scenes, separated by commas>");
    expect(SCENE_NOTE).toContain("A scene the task says is a picture already made has no still");
    const blind = storyboardNote({ scenes: [{ kind: "product", photos: 1, example: false, line: "" }], shape: "tall", seconds: 6, seen: false, loop: true });
    expect(blind).toContain("one scene: one clip");
    expect(blind).toContain("Each clip is 6 seconds");
    expect(blind).toContain("You are not shown the photos");
    // No picture already made: no face to stop on.
    expect(blind).not.toContain("### Face");
    expect(blind).not.toContain("scene example");
    expect(blind.endsWith(LOOP_NOTE)).toBe(true);
  });
});
