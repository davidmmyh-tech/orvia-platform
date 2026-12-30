import { VIDEO_CLIPS_MAX } from "@/modules/core/ai/ai.module";
import { PLAN_MAKERS, planSystemTurn, planTasksNote } from "./plan-rules";
import { ON_ITEMS, ON_SHAPE } from "./put-on-rules";
import { BRIEF_LINE_MAX, BRIEF_LINES, briefShape, briefShared, briefNote, briefPartOf, briefWritten, DIRECTION_MAX, directionNote, filesOfBrief, PAGE_SECTIONS_MAX, PICTURE_SCENES_MAX, PRODUCT_SCENES_MAX, readBrief, readStoryboard, REFERENCES_SHARED, STORYBOARD_IDEAS, STORYBOARD_IDEAS_MAX, STORYBOARD_SCENES_MAX, storyboardShape, storyboardOfTask, storyboardProblem, usesDesignerPictures, VIDEO_WORK_SHAPE } from "./task-brief-rules";
import { taskRequest } from "./task-rules";
import { defaultSound, SOUND_BOTH, soundShape } from "./video-sound-rules";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const any = { files: null };
const NO_END = { on: false, items: [], text: "", productId: null, discountId: null, language: null };

const BRIEF_SHAPE = briefShape();
const BRIEF_SHARED = briefShared();
const STORYBOARD_SHAPE = storyboardShape();
const SOUND_SHAPE = soundShape(SOUND_BOTH);

describe("a brief", () => {
  it("has a part per role that makes posts, a picture, a video or a page, and none for the others", () => {
    expect([briefPartOf("designer"), briefPartOf("video"), briefPartOf("web"), briefPartOf("social"), briefPartOf("chat"), briefPartOf("nobody")]).toEqual(["pictures", "video", "page", "posts", null, null]);
    expect([DIRECTION_MAX, BRIEF_LINE_MAX, PAGE_SECTIONS_MAX, PICTURE_SCENES_MAX, PRODUCT_SCENES_MAX]).toEqual([600, 200, 8, 6, 3]);
    // Every scene is a clip: a full storyboard is within what one video is joined from.
    expect(STORYBOARD_SCENES_MAX).toBeLessThanOrEqual(VIDEO_CLIPS_MAX);
  });

  it("only the role's own part is read, and nothing is no brief", () => {
    const all = { pictures: [{ shows: "A cup" }], video: { scenes: [{ kind: "picture", fileId: A }] }, page: { purpose: "Order" } };
    expect(Object.keys(readBrief("designer", all, any)!)).toEqual(["pictures"]);
    expect(Object.keys(readBrief("video", all, any)!)).toEqual(["video"]);
    expect(Object.keys(readBrief("web", all, any)!)).toEqual(["page"]);
    expect(readBrief("social", all, any)).toBeNull();
    for (const nothing of [null, undefined, "text", [], {}, { pictures: [] }, { pictures: [{ shows: "  " }] }]) expect(readBrief("designer", nothing, any)).toBeNull();
    expect(readBrief("web", { page: { purpose: "", sections: [] } }, any)).toBeNull();
    expect(readBrief("video", { video: { scenes: [] } }, any)).toBeNull();
  });

  it("the Social manager's: how many posts, a whole number within what a draft holds, told to it; with none said, that is told to who wrote it", () => {
    expect(readBrief("social", { posts: 8 }, any)).toEqual({ posts: 8 });
    expect(readBrief("social", briefWritten("social", { role: "social", what: "Posts", posts: 8 }), any)).toEqual({ posts: 8 });
    for (const none of [undefined, {}, { posts: 0 }, { posts: 31 }, { posts: 2.5 }, { posts: "8" }]) {
      const dropped: string[] = [];
      expect(readBrief("social", none, { ...any, drop: ({ part, code }) => dropped.push(`${part} ${code}`) })).toBeNull();
      expect(dropped).toEqual(["brief not_read"]);
    }
    expect(briefNote("social", { posts: 8 })).toContain("Write exactly 8 posts");
  });

  it("the Designer's pictures: what each shows, its product by the brief's name, only the photos allowed, a format or none", () => {
    const read = readBrief("designer", { pictures: [{ shows: `  The   cup ${"x".repeat(300)}`, product: "house blend", photos: [A, B, A, "not-an-id"], format: "tall", on: null }, { shows: "The beans", product: "Unknown", format: "round" }, ...Array.from({ length: 10 }, () => ({ shows: "More" }))] }, { files: new Set([A]), products: ["House blend"] })!;
    expect(read.pictures).toHaveLength(8);
    expect(read.pictures![0]).toEqual({ shows: `The cup ${"x".repeat(192)}`, products: [{ name: "House blend", photos: [A] }], format: "tall", on: null });
    expect(read.pictures![1]).toEqual({ shows: "The beans", products: [{ name: "Unknown", photos: [] }], format: null, on: null });
    // Reading what was read gives it back: what is stored is what the reader built.
    expect(readBrief("designer", read, any)).toEqual(read);
  });

  it("the Web designer's page: what it is for and its sections in order", () => {
    const read = readBrief("web", { page: { purpose: " Lead people to  order ", sections: ["The offer", "  ", { says: "The sets" }, 4, ...Array.from({ length: 10 }, () => "More")] } }, any)!;
    expect(read.page!.purpose).toBe("Lead people to order");
    expect(read.page!.sections.slice(0, 3)).toEqual(["The offer", "The sets", "More"]);
    expect(read.page!.sections).toHaveLength(8);
    expect(readBrief("web", read, any)).toEqual(read);
    // Sections alone are a brief too.
    expect(readBrief("web", { page: { sections: ["The offer"] } }, any)).toEqual({ page: { purpose: "", sections: ["The offer"] } });
  });
});

describe("a storyboard", () => {
  it("is scenes in order, each a picture brought to life or the product in a setting, mixed freely, with a shape and whether it loops", () => {
    // A film a page's scroll plays is silent, carries nothing and never loops, whatever is written; any other says nothing of a scroll.
    const film = readStoryboard({ shape: "tall", scroll: true, loop: true, sound: { music: { on: true }, voice: { on: true, script: "Hello" } }, on: { logo: true, end: { on: true, items: ["logo"] } }, scenes: [{ kind: "product", photos: [A] }] }, { files: null })!;
    expect(film).toMatchObject({ scroll: true, loop: false, sound: { music: { on: false }, voice: { on: false } }, on: { logo: false, end: { on: false } } });
    expect(readStoryboard({ shape: "tall", scroll: "yes", scenes: [{ kind: "product", photos: [A] }] }, { files: null })).not.toHaveProperty("scroll");
    const board = readStoryboard({ shape: "wide", loop: true, note: " Calm ", scenes: [{ kind: "product", photos: [A, B], line: " On a  counter ", example: C }, { kind: "picture", fileId: C, line: "It turns" }, { kind: "picture", picture: 2 }, { kind: "sound" }, "x"] }, { files: null, plan: true })!;
    expect(board).toEqual({
      shape: "wide",
      loop: true,
      note: "Calm",
      scenes: [
        { kind: "product", photos: [A, B], line: "On a counter", example: C },
        { kind: "picture", fileId: C, picture: null, line: "It turns" },
        { kind: "picture", fileId: null, picture: 2, line: "" },
      ],
      // A video that loops plays muted where it is shown: no music unless it says so.
      sound: defaultSound({ loop: true }),
      // And carries no logo unless it says so: the page it loops in shows it.
      on: { logo: false, end: NO_END },
    });
    expect(board.sound.music.on).toBe(false);
    expect(readStoryboard(board, { files: null, plan: true })).toEqual(board);
    expect(usesDesignerPictures(board)).toBe(true);
    expect(filesOfBrief({ video: board })).toEqual([A, B, C]);
    // Defaults: tall, no loop.
    expect(readStoryboard({ shape: "portrait", loop: "yes", scenes: [{ kind: "picture", fileId: A }] }, any)).toMatchObject({ shape: "tall", loop: false });
  });

  it("a scene that names nothing to start from is dropped alone: a video is never made from words, a product's look never made up", () => {
    const sent = { files: new Set([A]), plan: false };
    const board = readStoryboard({ scenes: [{ kind: "picture", fileId: B, line: "Not sent" }, { kind: "product", photos: [B], line: "No photo sent" }, { kind: "picture", picture: 1 }, { kind: "product", photos: [A, B], line: "On a counter", example: B }] }, sent)!;
    // Outside a plan there is no "n-th picture of the Designer's task".
    expect(board.scenes).toEqual([{ kind: "product", photos: [A], line: "On a counter", example: null }]);
    expect(readStoryboard({ scenes: [{ kind: "product", photos: [], line: "A bottle on a beach" }] }, any)).toBeNull();
  });

  it("holds at most six picture scenes and three product scenes", () => {
    const board = readStoryboard({ scenes: [...Array.from({ length: 8 }, () => ({ kind: "picture", fileId: A })), ...Array.from({ length: 5 }, () => ({ kind: "product", photos: [A] }))] }, any)!;
    expect(board.scenes.filter((scene) => scene.kind === "picture")).toHaveLength(6);
    expect(board.scenes.filter((scene) => scene.kind === "product")).toHaveLength(3);
  });

  it("a person's storyboard that cannot be made is said so, not trimmed", () => {
    const picture = { kind: "picture", fileId: A };
    const product = { kind: "product", photos: [A] };
    expect(storyboardProblem({ scenes: [picture, product] })).toBeNull();
    expect(storyboardProblem({ scenes: [] })).toEqual({ field: "scenes", rule: "isNotEmpty" });
    expect(storyboardProblem({ scenes: Array.from({ length: 7 }, () => picture) })).toEqual({ field: "scenes", rule: "arrayMaxSize" });
    expect(storyboardProblem({ scenes: Array.from({ length: 4 }, () => product) })).toEqual({ field: "scenes", rule: "arrayMaxSize" });
    expect(storyboardProblem({ scenes: [picture, { kind: "product", photos: [] }] })).toEqual({ field: "scenes.1.photos", rule: "isNotEmpty" });
    expect(storyboardProblem({ scenes: [{ kind: "picture" }] })).toEqual({ field: "scenes.0.fileId", rule: "isNotEmpty" });
    // The Designer's n-th picture is a plan's alone.
    expect(storyboardProblem({ scenes: [{ kind: "picture", picture: 2 }] })).toEqual({ field: "scenes.0.fileId", rule: "isNotEmpty" });
    expect(storyboardProblem({ scenes: [{ kind: "picture", picture: 2 }] }, true)).toBeNull();
  });

  it("reads the shape every video was asked in before: from pictures a picture scene each, a product scene as many scenes as it asked for", () => {
    expect(readStoryboard({ from: "pictures", fileIds: [A, B], note: "Slow and calm", shape: "square" }, any)).toEqual({ shape: "square", loop: false, note: "Slow and calm", scenes: [{ kind: "picture", fileId: A, picture: null, line: "" }, { kind: "picture", fileId: B, picture: null, line: "" }], sound: defaultSound(), on: { logo: true, end: NO_END } });
    // No "from": pictures, as every item written before there were two.
    expect(readStoryboard({ fileIds: [A] }, any)!.scenes).toEqual([{ kind: "picture", fileId: A, picture: null, line: "" }]);
    const product = readStoryboard({ from: "product", fileIds: [A, B], note: "On a marble counter", shape: "tall", scenes: 2, sceneFileId: C }, any)!;
    expect(product.scenes).toEqual([{ kind: "product", photos: [A, B], line: "On a marble counter", example: C }, { kind: "product", photos: [A, B], line: "On a marble counter", example: C }]);
    expect(readStoryboard({ from: "product", fileIds: [A], scenes: 9 }, any)!.scenes).toHaveLength(3);
    // Held to the pictures sent, as the new shape is.
    expect(readStoryboard({ from: "pictures", fileIds: [A, B] }, { files: new Set([B]) })!.scenes).toHaveLength(1);
    expect(readStoryboard({ from: "product", fileIds: [A] }, { files: new Set([B]) })).toBeNull();
  });

  it("a stored task's storyboard is the one decided for it, else what its old columns say", () => {
    const old = { brief: null, format: "wide", scenes: null, sceneFileId: null, sourceFileIds: [A, B], waitsForId: null, what: "Slow" };
    expect(storyboardOfTask(old)).toMatchObject({ shape: "wide", note: "Slow", scenes: [{ kind: "picture", fileId: A }, { kind: "picture", fileId: B }] });
    expect(storyboardOfTask({ ...old, scenes: 2, sceneFileId: C, what: "On a counter" })!.scenes).toEqual([{ kind: "product", photos: [A, B], line: "On a counter", example: C }, { kind: "product", photos: [A, B], line: "On a counter", example: C }]);
    // A plan's video given no picture: the pictures of the Designer's task it waits for, in order.
    const planned = storyboardOfTask({ ...old, format: null, sourceFileIds: [], waitsForId: "task" })!;
    expect(planned.shape).toBe("tall");
    expect(planned.scenes).toHaveLength(6);
    expect(planned.scenes[2]).toEqual({ kind: "picture", fileId: null, picture: 3, line: "" });
    // Nothing to start from at all.
    expect(storyboardOfTask({ ...old, sourceFileIds: [] })).toBeNull();
    // A storyboard stored with the task wins over the columns.
    const decided = { video: { shape: "square", loop: true, note: "", scenes: [{ kind: "product", photos: [C], line: "At dusk", example: null }] } };
    expect(storyboardOfTask({ ...old, brief: decided })).toEqual({ ...decided.video, sound: defaultSound({ loop: true }), on: { logo: false, end: NO_END } });
  });

  it("carries its sound: music unless it says none, a voiceover only when it says one, in the language given", () => {
    const scenes = [{ kind: "picture", fileId: A }];
    // Nothing said: light music, no voice, Arabic unless the workspace's content is English.
    expect(readStoryboard({ scenes }, any)!.sound).toEqual({ music: { on: true, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } });
    expect(readStoryboard({ scenes }, { files: null, language: "en" })!.sound.voice.language).toBe("en");
    // What is written stands, cut to its bounds; a script keeps its lines.
    const said = readStoryboard({ scenes, sound: { music: { on: false, mood: `  calm   and warm ${"x".repeat(200)}` }, voice: { on: true, script: "  Line one.\nLine two.  ", language: "en", voice: " adam " } } }, any)!.sound;
    expect(said.music.on).toBe(false);
    expect(said.music.mood).toHaveLength(120);
    expect(said.music.mood.startsWith("calm and warm")).toBe(true);
    expect(said.voice).toEqual({ on: true, script: "Line one.\nLine two.", language: "en", voice: "adam" });
    // An empty script is none: the Videographer writes it.
    expect(readStoryboard({ scenes, sound: { voice: { on: true, script: "  " } } }, any)!.sound).toEqual({ music: { on: true, mood: "" }, voice: { on: true, script: null, language: "ar", voice: null } });
    // A looping video with music asked for keeps it.
    expect(readStoryboard({ scenes, loop: true, sound: { music: { on: true } } }, any)!.sound.music.on).toBe(true);
  });

  it("reads a stored task's storyboard that says nothing of sound as music on, except a video already made, which is the silent video it is", () => {
    const old = { brief: null, format: "wide", scenes: null, sceneFileId: null, sourceFileIds: [A, B], waitsForId: null, what: "Slow" };
    const before = { video: { shape: "tall", loop: false, note: "", scenes: [{ kind: "picture", fileId: A, picture: null, line: "" }] } };
    expect(storyboardOfTask({ ...old, brief: before })!.sound.music.on).toBe(true);
    expect(storyboardOfTask({ ...old, brief: before }, true)!.sound).toEqual({ music: { on: false, mood: "" }, voice: { on: false, script: null, language: "ar", voice: null } });
    // The old columns, and a plan's video given no picture, the same.
    expect(storyboardOfTask(old)!.sound.music.on).toBe(true);
    expect(storyboardOfTask(old, true)!.sound.music.on).toBe(false);
    expect(storyboardOfTask({ ...old, format: null, sourceFileIds: [], waitsForId: "task" }, true)!.sound.music.on).toBe(false);
    // Sound that was decided stands whether or not the video was made.
    const decided = { video: { ...before.video, sound: { music: { on: true, mood: "soft piano" }, voice: { on: false } } } };
    expect(storyboardOfTask({ ...old, brief: decided }, true)!.sound.music).toEqual({ on: true, mood: "soft piano" });
  });

  it("tells the Team chat that a storyboard says its sound", () => {
    expect(BRIEF_SHAPE).toContain(SOUND_SHAPE);
    expect(SOUND_SHAPE).toContain("Music is light and instrumental and is on unless the person asked for none or the video loops");
    expect(SOUND_SHAPE).toContain("A voiceover is off unless the person asked for one");
    expect(SOUND_SHAPE).toContain('"ar" is Egyptian Arabic');
  });
});

describe("what a role is told of what was decided", () => {
  it("the Designer: the decided pictures first, in order, each with its product's photos by their place; the craft stays its own", () => {
    const note = briefNote("designer", { pictures: [{ shows: "The cup at dawn", products: [{ name: "House blend", photos: [B] }], format: "tall", on: null }, { shows: "The beans", products: [], format: null, on: null }] }, [A, B])!;
    expect(note).toContain("[What was decided for the pictures]");
    expect(note).toContain("1. The cup at dawn | product: House blend (photo 2) | format: tall");
    expect(note).toContain("2. The beans");
    // A product not named in the brief is still its photo's.
    expect(briefNote("designer", { pictures: [{ shows: "The cup", products: [{ name: null, photos: [A] }], format: null, on: null }] }, [A])).toContain("1. The cup | the product in photo 1");
    expect(note).toContain("the composition, the light and the style are yours");
    expect(note).toContain("every post still gets a picture");
    expect(briefNote("designer", null)).toBeNull();
    expect(briefNote("social", { pictures: [{ shows: "x", products: [], format: null, on: null }] })).toBeNull();
  });

  it("the Web designer: what the page is for and its sections; the layout and the words stay its own", () => {
    const note = briefNote("web", { page: { purpose: "Lead people to order", sections: ["The offer", "The sets"] } })!;
    expect(note).toBe("[What was decided for the page]\nWhat the page is for: Lead people to order\nIts sections, in this order, and what each must say or show:\n1. The offer\n2. The sets\nThis was decided with the person: write the page to it. The layout and the words are yours.");
  });

  it("every task of a campaign is given its direction, right after the goal, and its brief before the task", () => {
    const direction = "A warm winter evening at home.";
    const asked = taskRequest({ goal: "Sell the gift sets", summary: "", what: "Pictures for the posts", products: [], startFrom: null, direction, brief: "[What was decided for the pictures]\n1. The cup" }).content;
    expect(asked).toBe(`[Campaign goal]\nSell the gift sets\n\n${directionNote(direction)}\n\n[What was decided for the pictures]\n1. The cup\n\n[Your task]\nPictures for the posts`);
    expect(directionNote(direction)).toContain("Everything made for this campaign follows it");
    // No direction, no brief: the request is what it always was.
    expect(taskRequest({ goal: "Sell", summary: "", what: "Posts", products: [], startFrom: null, direction: "", brief: null }).content).toBe("[Campaign goal]\nSell\n\n[Your task]\nPosts");
  });

  it("the Team chat is told one shape, the same for a plan and a chat's campaign: what, never how", () => {
    expect(BRIEF_SHAPE).toContain("You decide what each piece is; the role works out how");
    expect(BRIEF_SHAPE).toContain(`- designer: {"pictures": [{"shows":`);
    expect(BRIEF_SHAPE).toContain(`- video: {"video": the video's storyboard}`);
    expect(BRIEF_SHAPE).toContain(`A video is written as its storyboard: {"shape": "tall, square, wide", "loop": true or false, "scenes":`);
    expect(BRIEF_SHAPE).toContain(`- web: {"page": {"kind":`);
    expect(BRIEF_SHAPE).toContain("At most 6 picture scenes and 3 product scenes");
    expect(BRIEF_SHAPE).toContain("with no photo id given to you, write none");
  });
});

describe("the storyboards the Team chat is taught to write", () => {
  it("are told wherever a storyboard's shape is: a plan's line, a chat's campaign and the chat's own video", () => {
    expect(BRIEF_SHAPE).toContain(STORYBOARD_IDEAS);
    expect(planSystemTurn("BRIEF").content).toContain(STORYBOARD_IDEAS);
    // A chat's campaign is told a plan's tasks on one line (team-proposals.ts): the text has no line break to lose.
    expect(STORYBOARD_IDEAS).not.toContain("\n");
    expect(planTasksNote(PLAN_MAKERS).replace(/\n/g, " ")).toContain(STORYBOARD_IDEAS);
    // The chat's own video is the same storyboard, which may carry what is put on it, as a plan's does: an offer's end card is written there too.
    expect(STORYBOARD_SHAPE).toContain(STORYBOARD_IDEAS);
    expect(STORYBOARD_SHAPE).toContain('"sound": its sound, "on": what is put on it');
    expect(VIDEO_WORK_SHAPE).toContain('its keys ("shape", "loop", "scenes", "sound", "on") stand in the item itself, beside "kind"');
  });

  it("each shared text is said once: whole in a plan, and beside the lines in a chat", () => {
    const count = (text: string, part: string) => text.split(part).length - 1;
    const plan = planSystemTurn("BRIEF").content;
    for (const shared of [STORYBOARD_SHAPE, SOUND_SHAPE, ON_SHAPE, STORYBOARD_IDEAS]) expect(count(plan, shared.slice(0, 80))).toBe(1);
    // A chat's campaign is told the lines alone: what they name is said once for every kind of work (proposal-rules.ts).
    const lines = planTasksNote(PLAN_MAKERS, BRIEF_LINES);
    for (const shared of BRIEF_SHARED) expect(lines).not.toContain(shared.text.slice(0, 80));
    expect(BRIEF_SHAPE.startsWith(BRIEF_LINES)).toBe(true);
    for (const shared of BRIEF_SHARED) expect(BRIEF_SHAPE).toContain(shared.text);
    // The four rules of every video and the check of a product's references are each one text.
    expect(STORYBOARD_SHAPE).toContain("Every video follows four rules, which you never plan or propose against");
    expect(REFERENCES_SHARED.text).toContain("leave that photo out, tell the person in a line what is wrong with it, and ask for a better one");
    expect(new Set([...BRIEF_SHARED, REFERENCES_SHARED].map((shared) => shared.key)).size).toBe(3);
  });

  it("are patterns and never kinds, inside the rules of every video", () => {
    expect(STORYBOARD_IDEAS).toContain("Patterns, not a menu (any other the goal needs is as good)");
    expect(STORYBOARD_IDEAS).toContain("each within the four rules of every video");
    for (const pattern of ["Offer:", "Collection:", "Looping opener for a store's page:", "Detail close-up:", "Occasion (Ramadan, Eid, a sale, a season)"]) expect(STORYBOARD_IDEAS).toContain(pattern);
    // A detail is never drawn: it is a close photo the person sent, or it is asked for.
    expect(STORYBOARD_IDEAS).toContain("a picture scene of a close photo the person sent, never a product scene; with none close enough, ask for one and invent no detail");
    expect(STORYBOARD_IDEAS).toContain("nothing religious on the product, its look unchanged");
    // Nothing the Team chat is told says a video is one of a fixed list of kinds.
    for (const said of [BRIEF_SHAPE, VIDEO_WORK_SHAPE, planTasksNote(PLAN_MAKERS)]) expect(said).not.toMatch(/a video is one of|kinds? of video|"from": ?"(pictures|product)"/i);
  });

  it("stay small, and say no number or item of their own", () => {
    expect(STORYBOARD_IDEAS.length).toBeLessThanOrEqual(STORYBOARD_IDEAS_MAX);
    expect(STORYBOARD_IDEAS_MAX).toBeLessThanOrEqual(900);
    // The one number is how many product scenes a storyboard holds: a collection of that many products.
    expect(STORYBOARD_IDEAS.match(/\d+/g)).toEqual([String(PRODUCT_SCENES_MAX)]);
    expect(STORYBOARD_IDEAS).toContain(`Collection: up to ${String(PRODUCT_SCENES_MAX)} products, a product scene each from its own photos`);
    // Every quoted word is a key the storyboard has: an item that can be put on, or "loop".
    const quoted = [...STORYBOARD_IDEAS.matchAll(/"([^"]+)"/g)].map((match) => match[1]!);
    expect(quoted).toEqual(["offer", "price", "storeAddress", "whatsapp", "storeAddress", "loop"]);
    for (const word of quoted.filter((word) => word !== "loop")) expect(ON_ITEMS).toContain(word);
  });

  it("leave the system texts the same from call to call, so the provider's cache can hit", () => {
    expect(planSystemTurn("BRIEF")).toEqual(planSystemTurn("BRIEF"));
    expect(planTasksNote(PLAN_MAKERS)).toBe(planTasksNote([...PLAN_MAKERS]));
    // Fixed texts: nothing of the day, the workspace or the call is in them.
    expect(STORYBOARD_IDEAS).not.toMatch(/\$\{|undefined|NaN/);
    expect(VIDEO_WORK_SHAPE).not.toMatch(/\$\{|undefined|NaN/);
  });
});
