import { findByWords, searchWords } from "./product-search-rules";

const STORE = [
  { id: "tote", names: ["Real leather tote", "شنطة توت جلد طبيعي"] },
  { id: "back", names: ["Black backpack", "شنطة ضهر سودا"] },
  { id: "wallet", names: ["Leather wallet", "محفظة جلد"] },
];
/** As the page's own search: a part of the name, whatever its case. */
const search = async (word: string) => STORE.filter((each) => each.names.some((name) => name.toLowerCase().includes(word)));
const find = async (question: string) => (await findByWords(question, search)).map((each) => each.id);

describe("finding a product by the words a person used", () => {
  it("finds one whose name is not the question (\"tote bag\" was told not to exist, 2026-12-26)", async () => {
    expect(await find("tote bag")).toEqual(["tote"]);
    expect(await find("the leather totes")).toEqual(["tote"]);
    expect(await find("شنطة التوت الجلد")).toEqual(["tote"]);
    expect(await find("الشنطة")).toEqual(["tote", "back"]);
  });

  it("answers nothing when no word is in any name", async () => {
    expect(await find("scented candles")).toEqual([]);
    expect(await find("؟!")).toEqual([]);
  });

  it("looks for each word once, without the article and the plural, and a few at most", () => {
    expect(searchWords("Totes, the TOTE and الشنطة! a dress")).toEqual(["tote", "the", "and", "شنطة", "dress"]);
    expect(searchWords("one two three four five six seven")).toHaveLength(5);
  });
});
