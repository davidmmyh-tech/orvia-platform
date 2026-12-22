import { PROPOSAL_FENCE, proposalNote, showable, splitProposals } from "./proposal-rules";

/** docs/features/ai-and-chat.md, Proposals */
describe("proposals in an answer", () => {
  it("tells the model the kinds and the one way to write them", () => {
    const note = proposalNote([{ kind: "campaign", about: "a campaign with its tasks" }]);
    expect(note).toContain("```proposal <kind>");
    expect(note).toContain("- campaign: a campaign with its tasks");
    expect(proposalNote([])).toBe("");
  });

  it("takes the blocks off what is shown and reads each, at most three, dropping one that is not JSON", () => {
    const text = 'Here is a plan.\n```proposal campaign\n{"goal": "Spring"}\n```\nAnd a product.\n```proposal product_drafts\n{"items": []}\n```\n```proposal campaign\nnot json\n```';
    expect(splitProposals(text)).toEqual({ text: "Here is a plan.\n\nAnd a product.", proposals: [{ kind: "campaign", payload: { goal: "Spring" } }, { kind: "product_drafts", payload: { items: [] } }] });
    const many = Array.from({ length: 5 }, () => '```proposal campaign\n{"goal": "x"}\n```').join("\n");
    expect(splitProposals(many).proposals).toHaveLength(3);
    // An answer cut inside a block shows what came before it.
    expect(splitProposals('Sure.\n```proposal campaign\n{"goal": ')).toEqual({ text: "Sure.", proposals: [] });
  });

  it("streams everything before a block, and holds back what could still start one", () => {
    expect(showable("Here you go.")).toBe(12);
    expect(showable(`Here.\n${PROPOSAL_FENCE} campaign`)).toBe(6);
    expect(showable("Here.\n``")).toBe(6);
    expect(showable("Here.\n```prop")).toBe(6);
    expect(showable("A `code` word")).toBe(13);
  });
});

describe("a proposal block on one line", () => {
  it("is read as well", () => {
    expect(splitProposals('Done. ```proposal page {"title": "Gifts", "note": "x"} ```')).toEqual({ text: "Done.", proposals: [{ kind: "page", payload: { title: "Gifts", note: "x" } }] });
  });
});
