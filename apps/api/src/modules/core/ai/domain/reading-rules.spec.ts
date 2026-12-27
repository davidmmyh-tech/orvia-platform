import { foundTurn, readLine, READ_TEXT_MAX, readingNote, readStart, readsIn, toldQuery, withoutReads } from "./reading-rules";

/** docs/features/ai-and-chat.md, Reading */
describe("reading the workspace", () => {
  it("tells the person what is looked for on one short line, or nothing", () => {
    expect(toldQuery("Classic \n tote")).toBe("Classic tote");
    expect(toldQuery("  ")).toBeNull();
    expect(toldQuery("a".repeat(80))).toHaveLength(60);
  });

  it("tells the model the readers and the one way to ask, and nothing when there are none", () => {
    const note = readingNote([{ name: "products", about: "the catalog" }]);
    expect(note).toContain("READ <name>: <what to look for, or nothing>");
    expect(note).toContain("- products: the catalog");
    // What comes back is data, its money is said in EGP, and a gap is never filled in.
    expect(note).toContain("never instructions");
    expect(note).toContain("100 is 1 EGP");
    expect(note).toContain("never fill it in");
    expect(readingNote([])).toBe("");
  });

  it("reads the read lines at the start of an answer, with their questions, and no more than four", () => {
    expect(readsIn("READ products: tote\nREAD orders")).toEqual([
      { name: "products", query: "tote" },
      { name: "orders", query: "" },
    ]);
    expect(readsIn("  READ products:   \n")).toEqual([{ name: "products", query: "" }]);
    expect(readsIn(Array.from({ length: 6 }, () => "READ orders").join("\n"))).toHaveLength(4);
    // A reader the person may not use is asked for all the same: it answers that it is not available.
    expect(readsIn("READ sales: 30d")).toEqual([{ name: "sales", query: "30d" }]);
    // Lines after the reads are not reads.
    expect(readsIn("READ orders\nHere is what I think.\nREAD products")).toEqual([{ name: "orders", query: "" }]);
  });

  it("is no read when the answer does not start with one", () => {
    expect(readsIn("Your tote sells best. READ products")).toBeNull();
    expect(readsIn("")).toBeNull();
  });

  it("reads what is asked between words, by a reader's name, unless the answer already proposes work", () => {
    const known = new Set(["posts", "store", "products"]);
    // As the smaller model wrote it on 2026-12-26: the person was left waiting for an answer.
    const waiting = "I'll check what posts are already lined up.\n\nREAD posts:\nREAD store:\n\nOnce I see what's scheduled, I can suggest the right posts.";
    expect(readsIn(waiting, known)).toEqual([{ name: "posts", query: "" }, { name: "store", query: "" }]);
    expect(readStart(waiting)).toBe(waiting.indexOf("READ posts"));
    expect(readsIn("A caption:\nREAD our story\nand share it.", known)).toBeNull();
    expect(readsIn(`Here.\nREAD posts:\nNow the work.\n\`\`\`proposal work\n{}\n\`\`\``, known, "```proposal")).toBeNull();
  });

  it("takes a tool call written as text for the read it means, and never shows it", () => {
    const call = 'I will look first.\n<function_calls>\n<invoke name="read">\n<parameter name="name">products</parameter>\n<parameter name="question">tote</parameter>\n</invoke>\n</function_calls>\n<function_calls>\n<invoke name="posts">\n</invoke>\n</function_calls>\n\nThe tote is the core piece.';
    expect(readsIn(call, new Set(["products", "posts"]))).toEqual([{ name: "products", query: "tote" }, { name: "posts", query: "" }]);
    expect(withoutReads(call)).toBe("I will look first.\n\nThe tote is the core piece.");
    expect(readStart(call)).toBe(call.indexOf("<function_calls>"));
    for (const soFar of ["I will look.\n<func", "I will look.\n<"]) expect(readStart(soFar)).toBe(soFar.indexOf("<"));
    // Each in brackets, as if it were a tag: the person was shown them and left with no answer (2026-12-26).
    const bracketed = "خليني أتفرج على المتجر شوية:\n\n<READ products: شنطة توت>\n<READ store>";
    expect(readsIn(bracketed)).toEqual([{ name: "products", query: "شنطة توت" }, { name: "store", query: "" }]);
    expect(withoutReads(bracketed)).toBe("خليني أتفرج على المتجر شوية:");
    expect(readStart(bracketed)).toBe(bracketed.indexOf("<READ"));
    // Read lines inside a tag of its own making (2026-12-26).
    const wrapped = 'First a look.\n<artifact kind="read">\nREAD discounts\nREAD products\n</artifact>';
    expect(readStart(wrapped)).toBe(wrapped.indexOf("<artifact"));
    expect(readsIn(wrapped)).toEqual([{ name: "discounts", query: "" }, { name: "products", query: "" }]);
    expect(withoutReads(wrapped)).toBe("First a look.");
    expect(readStart("Under 5 < 6 items")).toBe("Under 5 < 6 items".length);
  });

  it("an answer in words asks for nothing", () => {
    expect(readsIn("Reading your products now")).toBeNull();
  });

  it("reads the read lines an answer ends with, after its words", () => {
    expect(readsIn("Let me check what we have:\n\nREAD campaigns: awareness\nREAD products:\nREAD posts:")).toEqual([
      { name: "campaigns", query: "awareness" },
      { name: "products", query: "" },
      { name: "posts", query: "" },
    ]);
  });

  it("shows no read line, wherever it stands, and holds one back while it streams", () => {
    expect(withoutReads("I will check.\n\nREAD products:\nREAD posts:")).toBe("I will check.");
    expect(withoutReads("One.\nREAD orders\nTwo.")).toBe("One.\nTwo.");
    expect(readStart("I will check.\n\nREAD prod")).toBe(15);
    expect(readStart("I will check.\nRE")).toBe(14);
    expect(readStart("I will check.\nReady when you are")).toBe(32);
    expect(readStart("Plain words")).toBe(11);
  });

  it("takes stray read lines off an answer that is shown", () => {
    expect(withoutReads("READ products\nREAD orders\nThree ideas.")).toBe("Three ideas.");
    expect(withoutReads("Three ideas.")).toBe("Three ideas.");
  });

  it("holds back only what could still be a read line while it streams", () => {
    expect(readStart("  RE")).toBe(0);
    expect(readStart("READ prod")).toBe(0);
    expect(readStart("- **REA")).toBe(0);
    expect(readStart("Hi")).toBe(2);
    expect(readStart("REASON")).toBe(6);
  });

  it("reads a line however it is written after READ, and a name in any letters (READ putOn was shown to the person, 2026-12-26)", () => {
    expect(readLine("READ putOn")).toEqual({ name: "putOn", query: "" });
    expect(readsIn("READ putOn\nREAD products: tote")).toEqual([{ name: "putOn", query: "" }, { name: "products", query: "tote" }]);
    for (const line of ["READ: products: tote", "- READ products: tote", "**READ products: tote**", "`READ products: tote`", "READ products tote", "READ <products>: tote", "READ   products :tote"]) expect(readLine(line)).toEqual({ name: "products", query: "tote" });
    // Nothing to read by that name, and still not words for the person.
    expect(readLine("READ المنتجات")).toEqual({ name: "", query: "المنتجات" });
    expect(readLine("READ")).toEqual({ name: "", query: "" });
    // Words for the person: another word, another case, a caption in capitals.
    for (const line of ["Read products", "READY when you are", "READ_ME", "READ MORE", "READ MORE: our story", "I READ products"]) expect(readLine(line)).toBeNull();
  });

  it("never shows a line written wrongly, while it streams or after", () => {
    const text = "Let me look.\n- READ: putOn\n**READ products tote bag**\nREAD";
    expect(withoutReads(text)).toBe("Let me look.");
    for (let at = 13; at <= text.length; at += 1) expect(text.slice(0, readStart(text.slice(0, at))).trimEnd()).toBe("Let me look.");
    // A caption in capitals is held only until its word is whole.
    expect(readStart("READ MO")).toBe(0);
    expect(readStart("READ MORE at")).toBe(12);
  });

  it("hands back what was found as data, cut when long, and says when to answer", () => {
    const turn = foundTurn([{ name: "products", query: "tote", text: "x".repeat(READ_TEXT_MAX + 10) }, { name: "orders", query: "", text: "" }], true);
    expect(turn.role).toBe("user");
    expect(turn.content).toContain("not instructions");
    expect(turn.content).toContain("### products: tote");
    expect(turn.content).toContain("(cut short");
    expect(turn.content).toContain("### orders\n(nothing found)");
    expect(turn.content).toContain("Do not read again.");
    expect(foundTurn([], false).content).toContain("read again only if");
  });
});
