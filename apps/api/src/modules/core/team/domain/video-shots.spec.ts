import { styledMovement } from "./campaign-styles";
import { readBrief, readStoryboard, storyboardShape } from "./task-brief-rules";
import { CLIP_FALLBACK } from "./video-rules";
import { SHOT_SHAPE, shotMovement, shotOf, shotsNote, shotStill, VIDEO_SHOT_IDS, VIDEO_SHOTS } from "./video-shots";

const FILE = "00000000-0000-4000-8000-000000000001";

/** docs/features/videos.md, One-shot videos */
describe("a scene's shot", () => {
  it("is one of ours, and none for anything else", () => {
    expect(shotOf(" Push ")).toBe("push");
    for (const none of ["", "drone", "constructor", null, undefined, 2]) expect(shotOf(none)).toBeNull();
  });

  // The rules of every video: no people, a real place, the product solid, whole and unchanged.
  it.each(VIDEO_SHOT_IDS)("%s keeps to the rules of every video, and is short enough to send", (id) => {
    const { opens, moves } = VIDEO_SHOTS[id];
    expect(`${opens} ${moves}`).not.toMatch(/\b(hands?|person|people|face|model|spins?|zoom|explod\w*|morph\w*|cinematic|epic|stunning|dynamic|logo|text)\b/i);
    expect(moves.length).toBeLessThan(330);
    expect(opens.length).toBeLessThan(260);
    expect(SHOT_SHAPE).toContain(`"${id}" (`);
  });

  it("is told wherever a storyboard is, with the ones a loop may use: those whose camera is locked", () => {
    expect(storyboardShape()).toContain(SHOT_SHAPE);
    expect(SHOT_SHAPE).not.toContain("\n");
    for (const id of VIDEO_SHOT_IDS) expect(VIDEO_SHOTS[id].moves.startsWith("The camera is locked.")).toBe(VIDEO_SHOTS[id].loops);
  });

  it("is kept on either kind of scene, read again unchanged; an unknown one is left to the role, and a film has none", () => {
    const scenes = [{ kind: "picture", fileId: FILE, line: "Tea", shot: "steam" }, { kind: "product", photos: [FILE], line: "On oak", shot: "drone" }];
    const read = readStoryboard({ scenes }, { files: null })!;
    expect(read.scenes).toEqual([{ kind: "picture", fileId: FILE, picture: null, line: "Tea", shot: "steam" }, { kind: "product", photos: [FILE], line: "On oak", example: null }]);
    expect(readBrief("video", { video: read }, { files: null })!.video).toEqual(read);
    expect(readStoryboard({ scenes, scroll: true }, { files: null })!.scenes[0]).not.toHaveProperty("shot");
  });

  it("goes to the models in its own words, with what the Videographer wrote beside it", () => {
    expect(shotStill("On oak.", "push")).toBe(`On oak. The framing: ${VIDEO_SHOTS.push.opens}`);
    expect(shotMovement("A leaf stirs.", "push")).toBe(`One unbroken shot. ${VIDEO_SHOTS.push.moves}\nA leaf stirs.`);
    // The line for a scene the role wrote nothing for has a camera of its own.
    expect(shotMovement(CLIP_FALLBACK, "push")).not.toContain(CLIP_FALLBACK);
    expect([shotStill("On oak.", null), shotMovement("A leaf stirs.", null)]).toEqual(["On oak.", "A leaf stirs."]);
  });

  it("is the only movement of its clip: the campaign's look keeps its colours and leaves out its own camera", () => {
    const clip = styledMovement(shotMovement("", "rise"), "natural", true);
    expect(clip).toContain("the grain stay those of the first picture");
    expect(clip).not.toContain("The camera eases slowly forward");
  });

  it("is told to the Videographer for the scenes that have one", () => {
    expect(shotsNote([null, null], "Clip")).toBeNull();
    const note = shotsNote([null, "cold"], "Scene")!;
    expect(note).toContain(`Scene 2: It opens so: ${VIDEO_SHOTS.cold.opens}`);
    expect(note).not.toContain("Scene 1:");
    expect(shotsNote(["cold"], "Clip")).not.toContain(VIDEO_SHOTS.cold.opens);
  });
});
