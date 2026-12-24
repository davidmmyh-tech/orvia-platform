import { parsePlan, picturesAfterPosts, type PlanLine, PLAN_MAKERS, PLAN_MAX_TASKS, planRequest, planSystemTurn, startingStatus, TASK_WHAT_MAX, withoutLine, withWhat } from "./plan-rules";

const products = [
  { id: "p1", name: "Classic tote" },
  { id: "p2", name: "Card holder" },
];
const ids = () => {
  let next = 0;
  return () => `t${(next += 1)}`;
};
const answer = (tasks: unknown) => JSON.stringify({ tasks });
const parse = (text: string, makers: Parameters<typeof parsePlan>[1] = ["web", "social", "designer"]) => parsePlan(text, makers, products, ids());

describe("who a plan is for", () => {
  it("gives work to every role but the Team lead, who plans, and those asked directly; the Web designer makes landing pages", () => {
    expect(PLAN_MAKERS).toEqual(["social", "designer", "web"]);
  });
});

describe("the request", () => {
  it("keeps the brief in the system turn, and what changes in the turn after it", () => {
    expect(planSystemTurn("BRAND BRIEF\nBrand name: Test Brand 1").content).toMatch(/You are the Team lead[\s\S]*one JSON object[\s\S]*BRAND BRIEF\nBrand name: Test Brand 1$/);
    expect(planSystemTurn("A")).toEqual(planSystemTurn("A"));
    const turn = planRequest({ goal: "Winter launch", summary: "Goal: gift sets", messages: [{ role: "user", content: "Focus on gifts" }, { role: "assistant", content: "Noted" }], makers: ["web", "designer"], products: ["Classic tote"] });
    expect(turn).toEqual({
      role: "user",
      content: "[Campaign goal]\nWinter launch\n\n[Summary of the conversation so far]\nGoal: gift sets\n\n[Latest messages]\nBusiness: Focus on gifts\n\nTeam: Noted\n\n[Roles you may give work to]\nweb, designer\n\n[Products]\nClassic tote",
    });
    expect(planRequest({ goal: "Winter launch", summary: "", messages: [], makers: ["social"], products: [] }).content).toBe("[Campaign goal]\nWinter launch\n\n[Roles you may give work to]\nsocial");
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

  it("refuses what is not a plan", () => {
    const task = { role: "web", what: "A page" };
    expect(parse("no json here")).toBeNull();
    expect(parse(answer([]))).toBeNull();
    expect(parse(JSON.stringify({ plan: [task] }))).toBeNull();
    expect(parse(answer(Array.from({ length: PLAN_MAX_TASKS + 1 }, () => task)))).toBeNull();
    expect(parse(answer(Array.from({ length: PLAN_MAX_TASKS }, () => task)))).toHaveLength(PLAN_MAX_TASKS);
    expect(parse(answer([{ ...task, what: " " }]))).toBeNull();
    expect(parse(answer([{ ...task, what: "x".repeat(TASK_WHAT_MAX + 1) }]))).toBeNull();
    // Only the roles offered: not the Team lead, not one left out, not one that does not exist.
    expect(parse(answer([{ ...task, role: "lead" }]))).toBeNull();
    expect(parse(answer([{ ...task, role: "designer" }]), ["web"])).toBeNull();
    expect(parse(answer([{ ...task, role: "analyst" }]))).toBeNull();
    expect(parse(answer([task]), [])).toBeNull();
    // A task waits only for one before it.
    expect(parse(answer([{ ...task, waitsFor: 1 }]))).toBeNull();
    expect(parse(answer([task, { ...task, waitsFor: 3 }]))).toBeNull();
    expect(parse(answer([task, { ...task, waitsFor: 0 }]))).toBeNull();
  });
});

describe("a plan's pictures belong to its posts", () => {
  const line = (id: string, role: PlanLine["role"], waitsForId: string | null = null): PlanLine => ({ id, role, what: id, productIds: [], waitsForId });
  const shape = (lines: PlanLine[]) => lines.map(({ id, waitsForId }) => [id, waitsForId]);

  it("a Designer line beside the posts waits for them, and goes after them", () => {
    expect(shape(picturesAfterPosts([line("d", "designer"), line("s", "social")]))).toEqual([["s", null], ["d", "s"]]);
    // As the Team lead wrote it in a chat: the plan is read with the Designer after the posts.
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

  it("the Team lead is told posts have one writer and what one Designer task makes", () => {
    const said = planSystemTurn("BRIEF").content;
    expect(said).toContain("Posts have one writer");
    expect(said).toContain("makes at most 8 pictures");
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

  it("a task that waits starts waiting; the others are queued", () => {
    expect(lines.map(startingStatus)).toEqual(["queued", "waiting", "waiting"]);
  });
});
