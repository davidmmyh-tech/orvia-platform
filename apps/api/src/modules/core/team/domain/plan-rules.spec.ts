import { todayNote } from "@/modules/core/ai/ai.module";
import { DIRECTION_MAX } from "./task-brief-rules";
import { defaultSound } from "./video-sound-rules";
import { changedPlan, directionOf, directWorkNote, makersNow, planTasksNote, storedLines, unavailableIn, parsePlan, picturesAfterPosts, videoAfterPictures, VIDEO_MAKER, type PlanLine, PLAN_MAKERS, PLAN_MAX_TASKS, planRequest, planSystemTurn, standingPlanNote, startingStatus, TASK_WHAT_MAX, withoutLine, withWhat } from "./plan-rules";
import { POSTS_NOTE } from "./post-rules";

const NOW = new Date("2026-12-26T10:00:00Z");
const products = [
  { id: "p1", name: "Classic tote" },
  { id: "p2", name: "Card holder" },
];
const ids = () => {
  let next = 0;
  return () => `t${(next += 1)}`;
};
const answer = (tasks: unknown) => JSON.stringify({ tasks });
const parse = (text: string, makers: Parameters<typeof parsePlan>[1] = ["web", "social", "designer"]) => parsePlan(text, makers, products, ids())?.lines ?? null;
const PHOTO = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("who a plan is for", () => {
  it("gives work to every role but the Team chat, which plans, and those asked directly; the Web designer makes landing pages", () => {
    expect(PLAN_MAKERS).toEqual(["social", "designer", "video", "web"]);
    expect(VIDEO_MAKER).toBe("video");
  });

  it("a workspace's plan gives work only to the roles that can work there now: a page needs a store address, a video needs videos on", () => {
    expect(makersNow({ pages: true, videos: true })).toEqual(PLAN_MAKERS);
    expect(makersNow({ pages: false, videos: true })).toEqual(["social", "designer", "video"]);
    expect(makersNow({ pages: true, videos: false })).toEqual(["social", "designer", "web"]);
    expect(makersNow({ pages: false, videos: false })).toEqual(["social", "designer"]);
  });

  it("the Team chat is told only those roles, and why a kind of work is not there", () => {
    const all = planTasksNote(PLAN_MAKERS);
    expect(all).toContain("Give work only to these roles: social, designer, video, web.");
    expect(all).not.toContain("No landing page can be made here now");
    const some = planTasksNote(["social", "designer"]);
    expect(some).toContain("Give work only to these roles: social, designer.");
    expect(some).toContain("No landing page can be made here now, since the business's store has no address a page could open at: plan no page");
    expect(some).toContain("No video can be made here now: plan no video");
    expect(planSystemTurn("BRIEF", ["social", "designer"]).content).toContain("No landing page can be made here now");
  });

  it("tasks a chat proposed for a role that cannot work here are refused with why", () => {
    const tasks = [{ role: "social", what: "Posts" }, { role: "web", what: "A page" }, { role: "video", what: "A reel" }];
    expect(unavailableIn(tasks, PLAN_MAKERS)).toBeNull();
    expect(unavailableIn(tasks, ["social", "designer", "video"])).toBe("page");
    expect(unavailableIn(tasks, ["social", "designer", "web"])).toBe("video");
    expect(unavailableIn(tasks, ["social", "designer"])).toBe("page");
    expect(unavailableIn([{ role: "social" }], ["social", "designer"])).toBeNull();
    // What is no task list, or names a role that is none, is not this refusal: it is no plan at all.
    expect(unavailableIn("nothing", ["social"])).toBeNull();
    expect(unavailableIn([{ role: "analyst" }], ["social"])).toBeNull();
  });
});

describe("the request", () => {
  it("keeps the brief in the system turn, and what changes in the turn after it", () => {
    expect(planSystemTurn("BRAND BRIEF\nBrand name: Test Brand 1").content).toMatch(/You are the Team chat[\s\S]*one JSON object[\s\S]*BRAND BRIEF\nBrand name: Test Brand 1$/);
    expect(planSystemTurn("A")).toEqual(planSystemTurn("A"));
    const turn = planRequest({ now: NOW, goal: "Winter launch", summary: "Goal: gift sets", messages: [{ role: "user", content: "Focus on gifts" }, { role: "assistant", content: "Noted" }], makers: ["web", "designer"], products: ["Classic tote"] });
    expect(turn).toEqual({
      role: "user",
      content: `${todayNote(NOW)}\n\n[Campaign goal]\nWinter launch\n\n[Summary of the conversation so far]\nGoal: gift sets\n\n[Latest messages]\nBusiness: Focus on gifts\n\nTeam: Noted\n\n[Roles you may give work to]\nweb, designer\n\n[Products]\nClassic tote`,
    });
    expect(planRequest({ now: NOW, goal: "Winter launch", summary: "", messages: [], makers: ["social"], products: [] }).content).toBe(`${todayNote(NOW)}\n\n[Campaign goal]\nWinter launch\n\n[Roles you may give work to]\nsocial`);
  });
});

describe("parsePlan", () => {
  it("reads the tasks, also from an answer with words around the JSON", () => {
    const text = `Here is the plan:\n${answer([
      { role: "web", what: "  A landing page   for the gift sets ", products: ["classic tote", "Unknown thing", "Classic Tote"], waitsFor: null },
      { role: "designer", what: "A banner for the page", products: [], waitsFor: 1 },
      { role: "social", what: "Three posts announcing it" },
    ])}\nGood luck.`;
    expect(parse(text)).toEqual([
      { id: "t1", role: "web", what: "A landing page for the gift sets", productIds: ["p1"], waitsForId: null },
      { id: "t2", role: "designer", what: "A banner for the page", productIds: [], waitsForId: "t1" },
      { id: "t3", role: "social", what: "Three posts announcing it", productIds: [], waitsForId: null },
    ]);
  });

  it("reads the campaign's direction and each task's brief, by the one reader", () => {
    const read = parsePlan(
      JSON.stringify({
        direction: "  A warm winter evening at home.\n\n  Gifts being wrapped.  ",
        style: "Retro",
        tasks: [
          { role: "social", what: "Posts", brief: { pictures: [{ shows: "not a Social manager's" }] } },
          { role: "designer", what: "Pictures", brief: { pictures: [{ shows: "  The tote on a  table ", product: "classic tote", photos: [PHOTO, OTHER], format: "portrait", on: ["price"], banner: "x" }, { shows: "" }] } },
          { role: "web", what: "A page", brief: { page: { purpose: "Lead people to order", sections: ["The offer", { says: "The sets" }, ""] } } },
        ],
      }),
      ["web", "social", "designer"],
      products,
      ids(),
      new Set([PHOTO]),
    )!;
    expect(read.direction).toBe("A warm winter evening at home.\nGifts being wrapped.");
    expect(read.lines.map((line) => [line.role, line.brief])).toEqual([
      ["social", undefined],
      // A product by its name in the brief, only the photos the campaign carries, and nothing kept that is not part of the shape (an "on" that is not one is none).
      ["designer", { pictures: [{ shows: "The tote on a table", products: [{ name: "Classic tote", photos: [PHOTO] }], format: "portrait", on: null }] }],
      ["web", { page: { purpose: "Lead people to order", sections: ["The offer", "The sets"] } }],
    ]);
    // A plan with no direction, as every plan before: none.
    expect(parsePlan(answer([{ role: "social", what: "Posts" }]), ["social"], products, ids())).toEqual({ style: null, direction: "", lines: [expect.objectContaining({ role: "social" })] });
    expect(directionOf("x".repeat(DIRECTION_MAX + 50))).toHaveLength(DIRECTION_MAX);
    expect(directionOf(null)).toBe("");
  });

  it("refuses what is not a plan", () => {
    const task = { role: "web", what: "A page" };
    expect(parse("no json here")).toBeNull();
    expect(parse(answer([]))).toBeNull();
    expect(parse(JSON.stringify({ plan: [task] }))).toBeNull();
    expect(parse(answer(Array.from({ length: PLAN_MAX_TASKS + 1 }, () => task)))).toBeNull();
    expect(parse(answer(Array.from({ length: PLAN_MAX_TASKS }, () => task)))).toHaveLength(PLAN_MAX_TASKS);
    expect(parse(answer([{ ...task, what: " " }]))).toBeNull();
    expect(parse(answer([{ ...task, what: "x".repeat(TASK_WHAT_MAX + 1) }]))).toBeNull();
    // Only the roles offered: not the Team chat, not one left out, not one that does not exist.
    expect(parse(answer([{ ...task, role: "chat" }]))).toBeNull();
    expect(parse(answer([{ ...task, role: "designer" }]), ["web"])).toBeNull();
    expect(parse(answer([{ ...task, role: "analyst" }]))).toBeNull();
    expect(parse(answer([task]), [])).toBeNull();
    // A task waits only for one before it.
    expect(parse(answer([{ ...task, waitsFor: 1 }]))).toBeNull();
    expect(parse(answer([task, { ...task, waitsFor: 3 }]))).toBeNull();
    // 0 names no task, as a model sometimes writes it.
    expect(parse(answer([task, { ...task, waitsFor: 0 }]))![1]).toMatchObject({ waitsForId: null });
  });
});

describe("a plan's pictures belong to its posts", () => {
  const line = (id: string, role: PlanLine["role"], waitsForId: string | null = null): PlanLine => ({ id, role, what: id, productIds: [], waitsForId });
  const shape = (lines: PlanLine[]) => lines.map(({ id, waitsForId }) => [id, waitsForId]);

  it("a Designer line beside the posts waits for them, and goes after them", () => {
    expect(shape(picturesAfterPosts([line("d", "designer"), line("s", "social")]))).toEqual([["s", null], ["d", "s"]]);
    // As the Team chat wrote it in a chat: the plan is read with the Designer after the posts.
    const read = parse(answer([{ role: "social", what: "Posts" }, { role: "designer", what: "Pictures" }]))!;
    expect(read[1]).toMatchObject({ role: "designer", waitsForId: read[0]!.id });
  });

  it("a plan already right, or with no posts, is left as it is", () => {
    const right = [line("s", "social"), line("d", "designer", "s")];
    expect(picturesAfterPosts(right)).toBe(right);
    const none = [line("c", "web"), line("d", "designer", "c")];
    expect(picturesAfterPosts(none)).toBe(none);
    // A second Designer line is another piece of work (a banner): only one set is made for the posts.
    expect(shape(picturesAfterPosts([line("s", "social"), line("d", "designer", "s"), line("b", "designer")]))).toEqual([["s", null], ["d", "s"], ["b", null]]);
    // Posts written from a picture: the Designer's line stays first.
    const from = [line("d", "designer"), line("s", "social", "d")];
    expect(picturesAfterPosts(from)).toBe(from);
  });

  it("no story is planned as a post in silence, and the Social manager writes none", () => {
    expect(planTasksNote(PLAN_MAKERS)).toContain("The team does not post stories");
    expect(POSTS_NOTE).toContain("when the task asks for one, write no post in its place, and say so");
  });

  it("the Team chat is told posts have one writer and what one Designer task makes", () => {
    const said = planSystemTurn("BRIEF").content;
    expect(said).toContain("Posts have one writer");
    expect(said).toContain("makes at most 8 pictures");
  });
});

describe("a plan's video is made of its pictures", () => {
  const line = (id: string, role: PlanLine["role"], waitsForId: string | null = null): PlanLine => ({ id, role, what: id, productIds: [], waitsForId });
  const shape = (lines: PlanLine[]) => lines.map(({ id, waitsForId }) => [id, waitsForId]);

  it("a video line that waits for nothing waits for the Designer's line, and goes after it", () => {
    expect(shape(videoAfterPictures([line("v", "video"), line("s", "social"), line("d", "designer", "s")]))).toEqual([["s", null], ["d", "s"], ["v", "d"]]);
    // As the Team chat wrote it in a chat: the pictures after the posts, the video after the pictures.
    const read = parse(answer([{ role: "social", what: "Posts" }, { role: "designer", what: "Pictures" }, { role: "video", what: "A reel" }]), ["social", "designer", "video"])!;
    expect(read.map((each) => each.role)).toEqual(["social", "designer", "video"]);
    expect(read[1]).toMatchObject({ waitsForId: read[0]!.id });
    expect(read[2]).toMatchObject({ waitsForId: read[1]!.id });
  });

  it("a plan already right, or with no Designer's line, is left as it is: the video is then made of the person's photos, or fails for want of one", () => {
    const right = [line("d", "designer"), line("v", "video", "d")];
    expect(videoAfterPictures(right)).toBe(right);
    const alone = [line("v", "video")];
    expect(videoAfterPictures(alone)).toBe(alone);
    expect(parse(answer([{ role: "video", what: "A reel" }]), ["video"])).toEqual([expect.objectContaining({ role: "video", waitsForId: null })]);
    // A video line that waits for something else is left as planned.
    const other = [line("s", "social"), line("d", "designer", "s"), line("v", "video", "s")];
    expect(videoAfterPictures(other)).toBe(other);
  });

  it("never waits for pictures that themselves start from the video", () => {
    const from = [line("v", "video"), line("d", "designer", "v")];
    expect(shape(videoAfterPictures(from))).toEqual([["v", null], ["d", "v"]]);
    const through = [line("v", "video"), line("s", "social", "v"), line("d", "designer", "s"), line("b", "designer")];
    expect(shape(videoAfterPictures(through))).toEqual([["s", "v"], ["d", "s"], ["b", null], ["v", "b"]]);
  });

  it("a storyboard of its own pictures and photos waits for nothing; one that takes the Designer's pictures waits for them", () => {
    const board = (scenes: unknown[]) => ({ video: { shape: "tall", scenes } });
    const plan = (tasks: unknown[]) => parsePlan(answer(tasks), ["social", "designer", "video"], products, ids(), new Set([PHOTO]))!.lines;
    // A product scene from the person's photos: the video starts at once, beside the pictures.
    const own = plan([{ role: "designer", what: "Pictures" }, { role: "video", what: "A reel", brief: board([{ kind: "product", photos: [PHOTO], line: "On a counter" }]) }]);
    expect(own.map((line) => [line.role, line.waitsForId])).toEqual([["designer", null], ["video", null]]);
    // A scene that is the Designer's second picture: it waits for that task, mixed with a product scene.
    const mixed = plan([{ role: "video", what: "A reel", brief: board([{ kind: "picture", picture: 2, line: "It turns" }, { kind: "product", photos: [PHOTO], line: "On a counter" }]) }, { role: "designer", what: "Pictures" }]);
    expect(mixed.map((line) => line.role)).toEqual(["designer", "video"]);
    expect(mixed[1]).toMatchObject({ waitsForId: mixed[0]!.id, brief: { video: { scenes: [{ kind: "picture", picture: 2 }, { kind: "product" }] } } });
    // With no Designer's line there is no such picture: the scene is dropped, and the rest stands.
    const alone = plan([{ role: "video", what: "A reel", brief: board([{ kind: "picture", picture: 1, line: "" }, { kind: "product", photos: [PHOTO], line: "On a counter" }]) }]);
    // A storyboard that says nothing of sound has light music and no voiceover.
    expect(alone[0]!.brief).toEqual({ video: { shape: "tall", loop: false, note: "", scenes: [{ kind: "product", photos: [PHOTO], line: "On a counter", example: null }], sound: defaultSound(), on: { logo: true, end: { on: false, items: [], text: "", productId: null, discountId: null, language: null } } } });
    // Nothing left of the storyboard: the line stands with no brief.
    expect(plan([{ role: "video", what: "A reel", brief: board([{ kind: "picture", picture: 1, line: "" }]) }])[0]!.brief).toBeUndefined();
    // A product scene that names no photo the campaign carries is no scene.
    expect(plan([{ role: "video", what: "A reel", brief: board([{ kind: "product", photos: [OTHER], line: "On a counter" }]) }])[0]!.brief).toBeUndefined();
  });

  it("the Team chat is told what the video role makes, what it waits for and that it costs far more than pictures", () => {
    const said = planSystemTurn("BRIEF").content;
    expect(said).toContain("The video role makes one short video, which is whatever its storyboard says. Give it one task");
    expect(said).toContain("Music is light and instrumental and is on unless the person asked for none");
    expect(said).toContain(`A video whose scenes are the designer's pictures has "waitsFor" the designer's task`);
    expect(said).toContain("A video costs far more than pictures");
    expect(said).toContain(`{"kind": "product", "photos": [ids of the person's photos of the product]`);
    expect(said).toContain("the role works out how");
    expect(said).toContain(`"direction" is the campaign's direction, in at most 600 characters`);
  });

  it("a plan with a video is not one where video is not offered", () => {
    expect(parse(answer([{ role: "video", what: "A reel" }]), ["social", "designer"])).toBeNull();
  });
});

describe("changing an approved plan", () => {
  const line = (id: string, role: PlanLine["role"], waitsForId: string | null = null): PlanLine => ({ id, role, what: "x", productIds: [], waitsForId });
  const task = (id: string, role: string, waitsForId: string | null = null) => ({ id, role, waitsForId });
  const run = (lines: PlanLine[], changes: Record<string, string>, tasks: ReturnType<typeof task>[]) => {
    const next = changedPlan(lines, new Map(Object.entries(changes)), tasks);
    return next && { waits: next.lines.map((each) => each.waitsForId), ended: Object.fromEntries(next.ended) };
  };

  it("a line of the same role takes the task's place, and starts where it did", () => {
    expect(run([line("n", "designer")], { n: "d" }, [task("s", "social"), task("d", "designer", "s")])).toEqual({ waits: ["s"], ended: { d: "n" } });
  });
  it("a picture for posts starts from them, in place of the one they had; other tasks stay", () => {
    expect(run([line("n", "designer")], { n: "s" }, [task("s", "social"), task("v", "video", "s")])).toEqual({ waits: ["s"], ended: {} });
    expect(run([line("n", "designer")], { n: "s" }, [task("s", "social"), task("d", "designer", "s")])).toEqual({ waits: ["s"], ended: { d: "n" } });
  });
  it("one made before the posts is not made to wait for them", () => {
    expect(run([line("n", "designer")], { n: "s" }, [task("d", "designer"), task("s", "social", "d")])).toEqual({ waits: [null], ended: { d: "n" } });
  });
  it("both changed together: the picture starts from the new posts", () => {
    expect(run([line("ns", "social"), line("nd", "designer", "ns")], { ns: "s", nd: "d" }, [task("s", "social"), task("d", "designer", "s")])).toEqual({ waits: [null, "ns"], ended: { s: "ns", d: "nd" } });
  });
  it("a picture that does not say what it is for goes to the only posts, or to those with none", () => {
    expect(run([line("n", "designer")], {}, [task("s", "social")])).toEqual({ waits: ["s"], ended: {} });
    expect(run([line("n", "designer")], {}, [task("s", "social"), task("d", "designer", "s")])).toEqual({ waits: ["s"], ended: { d: "n" } });
    expect(run([line("n", "designer")], {}, [task("s1", "social"), task("d", "designer", "s1"), task("s2", "social")])).toEqual({ waits: ["s2"], ended: {} });
  });
  it("a line that names nothing is added; one that names a task not there is refused", () => {
    expect(run([line("n", "social")], {}, [task("s", "social")])).toEqual({ waits: [null], ended: {} });
    expect(run([line("n", "social")], { n: "gone" }, [task("s", "social")])).toBeNull();
  });
});

/** docs/features/ai-and-chat.md, Campaigns and When a card is outdated */
describe("what the Team chat is told of work it can change", () => {
  const task = (id: string, status = "approved") => ({ id, role: "social", waitsForId: null, what: "Three posts", status });
  const post = { taskId: "s1", channel: "instagram", at: "Thursday 14 January 2027 at 18:30 (Cairo), tomorrow", picture: true, video: false, state: "scheduled" };

  it("a campaign's tasks by id and its posts, how to change one, and how to start another campaign beside it", () => {
    expect(standingPlanNote([])).toBe("");
    const told = standingPlanNote([{ title: "Spring sale", tasks: [task("s1"), { ...task("d1", "in_review"), role: "designer", waitsForId: "s1" }], posts: [post] }]);
    expect(told).toContain("[What this campaign already has]\n- task s1: social, done: made and approved: Three posts\n- task d1: designer, made, waits for the person to approve it, starts from task s1: Three posts");
    expect(told).toContain("- instagram, Thursday 14 January 2027 at 18:30 (Cairo), tomorrow, scheduled, with a picture (from task s1)");
    expect(told).toContain('"changes": the id of the task it changes');
    expect(told).toContain('with "separate": true, and it starts as a campaign of its own');
    // Posts written again are planned again, so the ones that keep their day are given it.
    expect(told).toContain("gives each one that keeps its day the date and the time it has in this list");
  });

  it("names each campaign when a chat started several, and which one a new task joins", () => {
    const told = standingPlanNote([{ title: "Spring sale", tasks: [task("s1")], posts: [] }, { title: "Eid offers", tasks: [task("s2")], posts: [] }]);
    expect(told).toContain('[What the campaign "Spring sale" already has]');
    expect(told).toContain('[What the campaign "Eid offers" already has]');
    expect(told).toContain('joins "Spring sale", or the campaign of the task the item changes');
  });

  it("work asked for directly by its id, so one still to approve is made again in its place and one that is done is not", () => {
    expect(directWorkNote([])).toBe("");
    const told = directWorkNote([{ id: "w1", role: "designer", what: "On marble", status: "in_review" }, { id: "w2", role: "video", what: "A reel", status: "approved", shots: [{ fileId: "f1", name: "tote.png" }] }]);
    expect(told).toContain("- work w1: designer, made, waits for the person to approve it: On marble");
    expect(told).toContain("- work w2: video, done: made and approved: A reel\n  - its picture (file id f1): tote.png");
    expect(told).toContain('"changes": the id of that work');
  });

  it("days and hours the person named are written as dates; none is made up", () => {
    expect(planTasksNote(PLAN_MAKERS)).toContain('is said in the social task\'s "what" as a date and a time (such as 2027-01-14 at 18:30), counted from today');
  });
});

describe("editing a draft plan", () => {
  const lines = [
    { id: "a", role: "web" as const, what: "A page", productIds: [], waitsForId: null },
    { id: "b", role: "designer" as const, what: "A banner", productIds: [], waitsForId: "a" },
    { id: "c", role: "social" as const, what: "Posts", productIds: [], waitsForId: "b" },
  ];

  it("removing a line frees the line that waited for it", () => {
    expect(withoutLine(lines, "a")).toEqual([{ ...lines[1], waitsForId: null }, lines[2]]);
    expect(withoutLine(lines, "nobody")).toEqual(lines);
  });

  it("changes one line's text", () => {
    expect(withWhat(lines, "b", "A wide banner")).toEqual([lines[0], { ...lines[1], what: "A wide banner" }, lines[2]]);
  });

  it("changes one line's brief with its text, and leaves it when none is given", () => {
    const brief = { page: { purpose: "Lead people to order", sections: ["The offer"] } };
    const edited = withWhat(lines, "a", "A page", brief);
    expect(edited[0]).toEqual({ ...lines[0], brief });
    expect(withWhat(edited, "a", "Another page")[0]).toEqual({ ...lines[0], what: "Another page", brief });
    // Emptied by the person: the line has none.
    expect(withWhat(edited, "a", "A page", null)[0]).toEqual(lines[0]);
  });

  it("a stored draft is read back by the one reader: a line stored before there were briefs has none", () => {
    expect(storedLines(lines)).toEqual(lines);
    expect(storedLines([{ ...lines[0], brief: { page: { purpose: "x".repeat(300), sections: [] } } }])[0]!.brief).toEqual({ page: { purpose: "x".repeat(200), sections: [] } });
    expect(storedLines([{ ...lines[2], brief: { page: { purpose: "Not the Social manager's" } } }])[0]).toEqual(lines[2]);
    expect(storedLines(null)).toEqual([]);
  });

  it("a task that waits starts waiting; the others are queued", () => {
    expect(lines.map(startingStatus)).toEqual(["queued", "waiting", "waiting"]);
  });
});
