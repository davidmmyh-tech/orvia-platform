import { countedWords } from "./missed-search-rules";

describe("the words counted when a search finds nothing", () => {
  it("are one spelling, however they were typed", () => {
    for (const typed of ["leather belt", "  Leather   BELT ", "ＬＥＡＴＨＥＲ belt"]) expect(countedWords(typed)).toBe("leather belt");
    expect(countedWords("حزام جلد")).toBe("حزام جلد");
    expect(countedWords("size 42")).toBe("size 42");
  });

  it("are never a phone, a number of someone's, an email or an address", () => {
    for (const typed of ["01012345678", "010 1234 5678", "call 0 1 0 1 2", "٠١٠١٢٣٤٥٦٧٨", "my number ٠١٠١٢", "owner-1@example.test", "https://example.test", "www.example.test"]) expect(countedWords(typed)).toBeNull();
  });

  it("are never a long line, which is more likely about the person", () => {
    expect(countedWords("a gift for my friend test shopper")).toBeNull();
    expect(countedWords("a".repeat(41))).toBeNull();
  });

  it("are never what is no word at all", () => {
    for (const typed of ["", "a", "!!!", "1234", "<b>bag</b>"]) expect(countedWords(typed)).toBeNull();
  });
});
