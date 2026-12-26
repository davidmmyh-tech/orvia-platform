import { PICTURE_WORDS_RULE, withoutWords, WRITES_NO_WORDS } from "./picture-words-rules";

describe("words on a picture", () => {
  it("are never drawn by a model: the rule goes after what is asked, and keeps what is printed on the product", () => {
    expect(withoutWords(" A can on a counter. ")).toBe(`A can on a counter.\n${PICTURE_WORDS_RULE}`);
    expect(PICTURE_WORDS_RULE).toContain("Draw no words, letters or numbers");
    expect(PICTURE_WORDS_RULE).toContain("printed on the product itself in its reference photo");
    expect(WRITES_NO_WORDS).toContain("never ask for any");
  });
});
