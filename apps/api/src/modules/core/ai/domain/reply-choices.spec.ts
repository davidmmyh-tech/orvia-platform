import { CHOICE_MAX_LENGTH, CHOICES_NOTE, splitChoices } from "./reply-choices";

describe("reply choices", () => {
  it("takes the closing options off a reply", () => {
    expect(splitChoices("What should lead?\n\n>> Quality\n>> The diet options\n>>  **A new brand** \n")).toEqual({ text: "What should lead?", choices: ["Quality", "The diet options", "A new brand"] });
    // Blank lines between the options do not matter.
    expect(splitChoices("Pick one.\n>> A\n\n>> B").choices).toEqual(["A", "B"]);
    expect(splitChoices("أيهما أولًا؟\n>> الجودة\n>> السعر")).toEqual({ text: "أيهما أولًا؟", choices: ["الجودة", "السعر"] });
  });

  it("leaves a reply whole when it does not end with a real choice", () => {
    const whole = (content: string) => expect(splitChoices(content)).toEqual({ text: content, choices: [] });
    whole("Here is the plan.");
    whole("One option only?\n>> Yes");
    whole(`Too many.\n${[1, 2, 3, 4, 5, 6].map((n) => `>> ${String(n)}`).join("\n")}`);
    whole(`Too long.\n>> A\n>> ${"x".repeat(CHOICE_MAX_LENGTH + 1)}`);
    whole("The same twice.\n>> A\n>> A");
    whole("An empty one.\n>> A\n>>");
    // Options with nothing asked before them.
    whole(">> A\n>> B");
    // Options in the middle are part of the text.
    whole("Pick.\n>> A\n>> B\nThen tell me why.");
    whole("");
  });

  it("tells the model how to ask, and not to ask what the brief says", () => {
    expect(CHOICES_NOTE).toContain('starting with ">> "');
    expect(CHOICES_NOTE).toContain("one question only");
    expect(CHOICES_NOTE).toContain("the brief already says");
  });
});
