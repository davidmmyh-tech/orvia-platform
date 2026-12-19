import { ROLE_IDS } from "./roles";
import { aboutCampaign, GENERAL, scopeOf, TALK_WINDOW, talkSystemTurn, talkWindow } from "./role-chat-rules";

describe("role chat rules", () => {
  it("tells each role its own craft, names the rest of the team, and ends with the brief", () => {
    for (const role of ROLE_IDS) {
      const turn = talkSystemTurn(role, "[Brief]\nA soap shop", "How to ask for a choice.");
      expect(turn.content).toContain("\nHow to ask for a choice.\n\n[Brief]");
      expect(turn.role).toBe("system");
      expect(turn.content.endsWith("\n\n[Brief]\nA soap shop")).toBe(true);
      expect(turn.content).toContain("Your specialty is");
      // Every other role is named as someone else's work.
      expect(turn.content.match(/the (Strategist|Copywriter|Social manager|Designer|Product designer|Store manager|Web designer) \(/g)).toHaveLength(ROLE_IDS.length - 1);
    }
    expect(talkSystemTurn("designer", "b", "n").content).toContain("You are the Designer");
    expect(talkSystemTurn("designer", "b", "n").content).not.toContain("the Designer (");
    // The same limits as the rest of the team's work.
    expect(talkSystemTurn("social", "b", "n").content).toContain("Never say that something was published");
  });

  it("tells the role that leads the campaign chats that this talk is about no campaign, and tells no other role so", () => {
    expect(talkSystemTurn("strategist", "b", "n").content).toContain("You also lead each campaign's own chat");
    for (const role of ["copywriter", "social", "designer", "product"] as const) expect(talkSystemTurn(role, "b", "n").content).not.toContain("You also lead each campaign's own chat");
  });

  it("is the same turn for the same role and brief, so it can be cached", () => {
    expect(talkSystemTurn("copywriter", "b", "n")).toEqual(talkSystemTurn("copywriter", "b", "n"));
  });

  it("names a conversation by its campaign, or general", () => {
    expect(scopeOf(null)).toBe(GENERAL);
    expect(scopeOf("c1")).toBe("c1");
  });

  it("gives the campaign as a turn of its own, with the summary only when there is one", () => {
    expect(aboutCampaign("Sell the winter sets", "")).toEqual({ role: "user", content: "[The campaign this conversation is about]\nSell the winter sets" });
    expect(aboutCampaign("Goal", "So far").content).toContain("\n\n[Summary of the campaign's own conversation so far]\nSo far");
  });

  it("reads the latest messages, oldest first, starting at one the person wrote", () => {
    const message = (index: number) => ({ role: index % 2 === 0 ? ("assistant" as const) : ("user" as const), n: index });
    // Latest first: 0 is the newest (an answer), 1 the question before it, and so on.
    const latestFirst = Array.from({ length: 25 }, (_, index) => message(index));
    const read = talkWindow(latestFirst);
    // The window's oldest (index 9) is the person's, so nothing is dropped.
    expect(read.map((m) => m.n)).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(read).toHaveLength(TALK_WINDOW);
    // An answer at the start is dropped.
    expect(talkWindow([message(1), message(2)]).map((m) => m.n)).toEqual([1]);
    expect(talkWindow([])).toEqual([]);
  });
});
