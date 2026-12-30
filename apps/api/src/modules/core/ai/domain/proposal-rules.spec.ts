import { kindBeingWritten, PROPOSAL_FENCE, proposalNote, showable, splitProposals } from "./proposal-rules";

/** docs/features/ai-and-chat.md, Proposals: what the person is told while the work is written */
describe("the part of the work being written", () => {
  it("is the last kind the block named, whole and offered; a storyboard's scene is none", () => {
    const kinds = ["work", "campaign", "video_work"];
    expect(kindBeingWritten('```proposal work\n{"items": [{"kind": "camp', kinds)).toBeNull();
    expect(kindBeingWritten('{"items": [{"kind": "campaign", "goal": "Spring"', kinds)).toBe("campaign");
    expect(kindBeingWritten('{"items": [{"kind": "campaign"}, {"kind":"video_work", "scenes": [{"kind": "product"', kinds)).toBe("video_work");
    expect(kindBeingWritten('{"items": [{"kind": "page"', kinds)).toBeNull();
  });
});

/** docs/features/ai-and-chat.md, Proposals */
/** What a block's text is read as, or null when it is not JSON. */
const blockOf = (json: string): unknown => splitProposals(`\`\`\`proposal work\n${json}\n\`\`\``).proposals[0]?.payload ?? null;

describe("a block whose brackets were left open", () => {
  it("is read when there is one way to close them, and never when more than a bracket is missing", () => {
    expect(blockOf('{"items": [{"a": [1, 2]}')).toEqual({ items: [{ a: [1, 2] }] });
    expect(blockOf('{"items": [{"a": "a ] or \\" } in a text"}\n}')).toEqual({ items: [{ a: 'a ] or " } in a text' }] });
    for (const broken of ['{"items": [{"a": "cut', '{"items": [{"a": }]}', '{"items": []}}', '{"items": [1,'] ) expect(blockOf(broken)).toBeNull();
  });
});

describe("proposals in an answer", () => {
  it("tells the model to draft first, then hand the work over as one block with an item per kind", () => {
    const note = proposalNote([{ kind: "campaign", about: "a campaign with its tasks" }, { kind: "page", about: "a new page" }]);
    expect(note).toContain("Only once they are happy with that draft, or tell you outright to propose or start now");
    expect(note).toContain('```proposal work\n{"items": [{"kind": "<kind>", "key": "value"}]}\n```');
    expect(note).toContain("One block in an answer, never two");
    expect(note).toContain("- campaign: a campaign with its tasks\n- page: a new page");
    // Strict: one JSON object, ids only as given, and only the kinds listed.
    expect(note).toContain("one JSON object and nothing else");
    expect(note).toContain("never make one up or change one");
    expect(note).toContain("Propose only the kinds below");
    // Any mix of kinds in one work; only what was asked for; the person confirms, and a refused part stops no other.
    expect(note).toContain("any of the kinds below may stand together in one block");
    expect(note).toContain("never split it over several answers");
    expect(note).toContain("Propose only what the person asked for or agreed to, and never more items than the goal needs");
    expect(note).toContain("nothing is made before they do");
    expect(note).toContain("one that cannot start does not stop the others");
    // Fixed text for a set of kinds, so the system turn stays cacheable.
    expect(proposalNote([{ kind: "page", about: "a new page" }])).toBe(proposalNote([{ kind: "page", about: "a new page" }]));
    expect(proposalNote([])).toBe("");
  });

  it("says a text several kinds lean on once, before the kinds, and whole also when one kind is offered alone", () => {
    const board = { key: "storyboard", text: "A video is written as its storyboard." };
    const on = { key: "on", text: "What is put on a piece." };
    const campaign = { kind: "campaign", about: "a campaign", shared: [board, on] };
    const video = { kind: "video_work", about: "a video", shared: [board] };
    const both = proposalNote([campaign, video, { kind: "page", about: "a new page" }]);
    expect(both.split(board.text).length - 1).toBe(1);
    expect(both.indexOf(board.text)).toBeLessThan(both.indexOf("- campaign: a campaign"));
    expect(both).toContain("- A video is written as its storyboard.\n- What is put on a piece.\nWhat you can propose, each as an item:\n- campaign: a campaign\n- video_work: a video\n- page: a new page");
    // Alone, a kind still has everything it names.
    expect(proposalNote([video])).toContain("- A video is written as its storyboard.\nWhat you can propose, each as an item:\n- video_work: a video");
    expect(proposalNote([video])).not.toContain(on.text);
    // No kind shares anything: nothing is said of it.
    expect(proposalNote([{ kind: "page", about: "a new page" }])).not.toContain("said once here");
  });

  it("reads the work's block, and holds it back while it streams", () => {
    const text = 'Two parts.\n```proposal work\n{"items": [{"kind": "page", "title": "Gifts", "note": "x"}]}\n```';
    expect(splitProposals(text)).toEqual({ text: "Two parts.", proposals: [{ kind: "work", payload: { items: [{ kind: "page", title: "Gifts", note: "x" }] } }], unread: [] });
    // Opened with the work's name alone, it is still the work.
    expect(splitProposals('Two parts.\n```work\n{"items": []}\n```', ["work", "page"])).toEqual({ text: "Two parts.", proposals: [{ kind: "work", payload: { items: [] } }], unread: [] });
    expect(showable("Two parts.\n```work\n{", ["work", "page"])).toBe(11);
  });

  it("takes the blocks off what is shown and reads each, at most three, dropping one that is not JSON", () => {
    const text = 'Here is a plan.\n```proposal campaign\n{"goal": "Spring"}\n```\nAnd a product.\n```proposal product_drafts\n{"items": []}\n```\n```proposal campaign\nnot json\n```';
    expect(splitProposals(text)).toEqual({ text: "Here is a plan.\n\nAnd a product.", proposals: [{ kind: "campaign", payload: { goal: "Spring" } }, { kind: "product_drafts", payload: { items: [] } }], unread: ["not_json"] });
    const many = Array.from({ length: 5 }, () => '```proposal campaign\n{"goal": "x"}\n```').join("\n");
    expect(splitProposals(many).proposals).toHaveLength(3);
    // An answer cut inside a block shows what came before it.
    expect(splitProposals('Sure.\n```proposal campaign\n{"goal": ')).toEqual({ text: "Sure.", proposals: [], unread: ["cut"] });
    // Opened with no name at all, it is the work.
    expect(splitProposals('Sure.\n```proposal\n{"items": []}\n```')).toEqual({ text: "Sure.", proposals: [{ kind: "work", payload: { items: [] } }], unread: [] });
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
    expect(splitProposals('Done. ```proposal page {"title": "Gifts", "note": "x"} ```')).toEqual({ text: "Done.", proposals: [{ kind: "page", payload: { title: "Gifts", note: "x" } }], unread: [] });
  });
});

describe("a block opened with the kind alone", () => {
  const kinds = ["campaign", "product_drafts", "page"];
  const text = 'I\'ll propose both products:\n\n```product_drafts\n{"items": [{"words": "Cola, 50 LE"}]\n}\n```\n\nOnce you confirm, they are prepared.';

  it("is read as that kind's proposal when the kind is offered now, and its JSON is never shown", () => {
    expect(splitProposals(text, kinds)).toEqual({ text: "I'll propose both products:\n\nOnce you confirm, they are prepared.", proposals: [{ kind: "product_drafts", payload: { items: [{ words: "Cola, 50 LE" }] } }], unread: [] });
    // Cut before its end: what came before it shows.
    expect(splitProposals('Sure.\n```product_drafts\n{"items": ', kinds)).toEqual({ text: "Sure.", proposals: [], unread: ["cut"] });
  });

  it("is left as written when its name is no kind offered now: an ordinary block of code", () => {
    expect(splitProposals(text).proposals).toEqual([]);
    expect(splitProposals("```pages\nhello\n```", kinds)).toEqual({ text: "```pages\nhello\n```", proposals: [], unread: [] });
  });

  it("is held back while it streams", () => {
    expect(showable("Here.\n```product_drafts\n{", kinds)).toBe(6);
    expect(showable("Here.\n```product_dr", kinds)).toBe(6);
    expect(showable("Here.\n```pages\n", kinds)).toBe(15);
    expect(showable("Here.\n```js\nlet a;", kinds)).toBe(18);
  });
});
