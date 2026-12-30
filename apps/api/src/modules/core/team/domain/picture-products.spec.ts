import { PICTURE_PRODUCTS_MAX, pictureSource, productsWithoutPhoto, severalProducts, shownNote, togetherRule, withOnlyProduct } from "./picture-products";
import { briefNote, filesOfBrief, readBrief } from "./task-brief-rules";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const tote = { name: "Classic tote", photos: [A] };
const wallet = { name: "Slim wallet", photos: [B] };
const bare = { name: "Card holder", photos: [] };
const all = new Set([A, B, C]);
const task = (...products: Array<{ name: string | null; photos: string[] }>) => ({ brief: { pictures: [{ products }] } });

/** docs/features/plan-and-tasks.md, The Designer's pictures */
describe("the products of a picture", () => {
  it("are read as a list, each with its own photos; a name alone, a product said twice, and the one product of a brief kept before", () => {
    const drops: string[] = [];
    const read = (picture: object) => readBrief("designer", { pictures: [{ shows: "On a table", ...picture }] }, { files: new Set([A, B]), products: ["Classic tote", "Slim wallet"], plan: true, drop: (drop) => drops.push(drop.code) })!.pictures![0]!.products;
    expect(read({ products: [{ name: "classic tote", photos: [A] }, "Slim wallet", { name: "Slim wallet", photos: [B] }, { photos: [] }] })).toEqual([tote, wallet]);
    expect(read({ product: "classic tote", photos: [A] })).toEqual([tote]);
    expect(read({ photos: [A] })).toEqual([{ name: null, photos: [A] }]);
    expect(read({})).toEqual([]);
    // One the brief does not list keeps its name: with no photo, it must not be taken for another.
    expect(read({ products: ["Card holder"] })).toEqual([bare]);
    expect(drops).toEqual([]);
    expect(read({ products: Array.from({ length: PICTURE_PRODUCTS_MAX + 1 }, (_, n) => `P${String(n)}`) })).toHaveLength(PICTURE_PRODUCTS_MAX);
    expect(drops).toEqual(["too_many"]);
  });

  it("several is more than one name, and those with no photo are counted", () => {
    expect(severalProducts([{ products: ["Classic tote"] }, task({ name: "classic  TOTE", photos: [A] })])).toBe(false);
    expect(severalProducts([task(tote), task(wallet)])).toBe(true);
    expect(severalProducts([{ products: ["Classic tote", "Slim wallet"] }])).toBe(true);
    expect(productsWithoutPhoto([task(tote, wallet, bare)])).toBe(1);
    expect(productsWithoutPhoto([{ products: ["Classic tote"] }, task({ name: null, photos: [A] })])).toBe(0);
    expect(productsWithoutPhoto([{ products: ["Classic tote"] }])).toBe(1);
  });

  it("of one product, a picture that does not say its photos is given them; one left without the product stays generic", () => {
    expect(withOnlyProduct([{ products: [] }], [A], "Classic tote")).toEqual([{ products: [tote] }]);
    expect(withOnlyProduct([{ products: [tote] }, { products: [] }], [A], "Classic tote")).toEqual([{ products: [tote] }, { products: [] }]);
    expect(withOnlyProduct([{ products: [{ name: "Classic tote", photos: [] }] }], [A], null)).toEqual([{ products: [tote] }]);
    expect(withOnlyProduct([{ products: [] }], [], null)).toEqual([{ products: [] }]);
  });

  it("each is drawn from its own photos: one of each first when the image model takes few, and one with none or no room is left out", () => {
    const many = { name: "Classic tote", photos: [A, C] };
    expect(pictureSource([many, wallet, bare], all, 2)).toEqual({ photos: [A, B], shown: [tote, wallet], left: [bare] });
    expect(pictureSource([many, wallet], all, 4).photos).toEqual([A, C, B]);
    expect(pictureSource([tote, wallet], all, 1)).toMatchObject({ photos: [A], left: [wallet] });
    // A photo deleted since is no photo; one photo of two products is sent once, for both.
    expect(pictureSource([tote, wallet], new Set([B]), 4)).toMatchObject({ photos: [B], left: [tote] });
    expect(pictureSource([tote, { ...wallet, photos: [A] }], all, 1)).toMatchObject({ photos: [A], left: [] });
    expect(pictureSource([], all, 4)).toEqual({ photos: [], shown: [], left: [] });
  });

  it("the image model is told which photo is which product only when there are several, and never their names", () => {
    expect(togetherRule(pictureSource([tote], all, 4))).toBe("");
    const rule = togetherRule(pictureSource([{ name: "Classic tote", photos: [A, C] }, wallet], all, 4));
    expect(rule).toContain("product 1 is in photos 1, 2; product 2 is in photo 3");
    expect(rule).toContain("Never mix two of them into one");
    expect(rule).not.toMatch(/tote|wallet/i);
  });

  it("the Designer is told what each picture shows, by the photos it sees", () => {
    const seen = [A, B];
    expect(shownNote(pictureSource([wallet], all, 4), seen)).toBe(" | product: Slim wallet (photo 2)");
    expect(shownNote(pictureSource([tote, wallet], all, 4), seen)).toBe(" | these products together: product 1, Classic tote (photo 1); product 2, Slim wallet (photo 2)");
    expect(shownNote(pictureSource([bare], all, 4), seen)).toBe(" | not shown, there is no photo to draw it from: Card holder | no product: a generic picture");
    const brief = { pictures: [{ shows: "Both on a shelf", products: [tote, wallet], format: null, on: null }] };
    expect(filesOfBrief(brief)).toEqual([A, B]);
    expect(briefNote("designer", brief, seen, 1)).toContain("1. Both on a shelf | product: Classic tote (photo 1) | not shown, there is no photo to draw it from: Slim wallet");
  });
});
