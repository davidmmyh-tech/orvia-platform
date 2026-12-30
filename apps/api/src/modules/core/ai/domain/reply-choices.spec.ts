import { asksWithoutChoices, CHOICE_MAX_LENGTH, choiceStart, CHOICES_NOTE, splitChoices, withChoices } from "./reply-choices";

describe("reply choices", () => {
  it("takes the closing options off a reply", () => {
    expect(splitChoices("What should lead?\n\n>> Quality\n>> The diet options\n>>  **A new brand** \n")).toEqual({ text: "What should lead?", choices: ["Quality", "The diet options", "A new brand"] });
    // Blank lines between the options do not matter.
    expect(splitChoices("Pick one.\n>> A\n\n>> B").choices).toEqual(["A", "B"]);
    expect(splitChoices("أيهما أولًا؟\n>> الجودة\n>> السعر")).toEqual({ text: "أيهما أولًا؟", choices: ["الجودة", "السعر"] });
  });

  it("shows lines that make no set of buttons as an ordinary list, and never the mark itself", () => {
    const listed = (content: string, text: string) => expect(splitChoices(content)).toEqual({ text, choices: [] });
    listed("Here is the plan.", "Here is the plan.");
    listed("One option only?\n>> Yes", "One option only?\n- Yes");
    listed(`Too many.\n${[1, 2, 3, 4, 5, 6].map((n) => `>> ${String(n)}`).join("\n")}`, `Too many.\n${[1, 2, 3, 4, 5, 6].map((n) => `- ${String(n)}`).join("\n")}`);
    listed(`Too long.\n>> A\n>> ${"x".repeat(CHOICE_MAX_LENGTH + 1)}`, `Too long.\n- A\n- ${"x".repeat(CHOICE_MAX_LENGTH + 1)}`);
    listed("The same twice.\n>> A\n>> A", "The same twice.\n- A\n- A");
    listed("An empty one.\n>> A\n>>", "An empty one.\n- A");
    // Options with nothing asked before them.
    listed(">> A\n>> B", "- A\n- B");
    listed("", "");
  });

  it("takes the options also when words follow them, which stay in the text", () => {
    expect(splitChoices("Pick.\n>> A\n>> B\nThen tell me why.")).toEqual({ text: "Pick.\nThen tell me why.", choices: ["A", "B"] });
    // Two sets: the last is the question, the first is part of the text.
    expect(splitChoices("One.\n>> A\n>> B\nTwo?\n>> C\n>> D")).toEqual({ text: "One.\n- A\n- B\nTwo?", choices: ["C", "D"] });
  });

  it("holds the options back while a reply streams", () => {
    expect(choiceStart("Pick.\n>> A")).toBe(6);
    expect(choiceStart("Pick.\n>")).toBe(6);
    expect(choiceStart("Pick.\n> a quote")).toBe(15);
    expect(choiceStart("Pick.")).toBe(5);
  });

  it("takes an option whose mark was escaped, as the stronger model wrote it", () => {
    const reply = "عايز إيه بالظبط؟\n\n\\>> فيديو صامت للشنطة\n\\>> سكريبت وكلام";
    expect(splitChoices(reply)).toEqual({ text: "عايز إيه بالظبط؟", choices: ["فيديو صامت للشنطة", "سكريبت وكلام"] });
    expect(choiceStart(reply)).toBe(reply.indexOf("\\"));
    expect(choiceStart("One.\n\\")).toBe(5);
  });

  it("knows a reply that ends by asking and gives nothing to pick", () => {
    for (const asks of ["What should lead?", "أنهي منتج الأول؟", "Two ways.\n\nWhich one do you want? Tell me.", "**Which one?**", "Which one?\n- Quality\n- Price", "Only one?\n>> Yes"]) expect(asksWithoutChoices(asks)).toBe(true);
    for (const not of ["Here is a draft.", "What sells it? Its handles.\n\nHere is the caption.", "See https://example.com/?a=1", "Which?\n>> A\n>> B", ""]) expect(asksWithoutChoices(not)).toBe(false);
  });

  it("puts the answers written for a question at its end, and leaves it alone when they make no set", () => {
    expect(splitChoices(withChoices("What should lead?", ">> Quality\n>> Price")!)).toEqual({ text: "What should lead?", choices: ["Quality", "Price"] });
    // Options the reply had that made no buttons are shown as its list, apart from the new ones.
    expect(splitChoices(withChoices("Lead?\n>> Quality", ">> Quality\n>> Price")!)).toEqual({ text: "Lead?\n- Quality", choices: ["Quality", "Price"] });
    expect(withChoices("What should lead?", "Quality or price.")).toBeNull();
    expect(withChoices("What should lead?", ">> Quality")).toBeNull();
  });

  it("tells the model how to ask, and not to ask what the brief says", () => {
    expect(CHOICES_NOTE).toContain('starting with ">> "');
    expect(CHOICES_NOTE).toContain("Never ask without them");
    expect(CHOICES_NOTE).toContain("the brief already says");
  });
});
