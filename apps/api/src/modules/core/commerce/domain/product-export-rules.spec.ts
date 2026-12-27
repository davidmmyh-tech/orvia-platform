import type { ProductDto, SpecDto } from "./catalog.dto";
import { csvCell, type ExportFacts, headerLine, plainTextOf, productLines } from "./product-export-rules";

const text = (en: string, ar = "") => ({ en, ar });
const doc = (...content: unknown[]) => ({ type: "doc", content });
const paragraph = (...words: string[]) => ({ type: "paragraph", content: words.map((word) => ({ type: "text", text: word })) });

const specs = [
  { id: "s1", name: text("Material"), type: "choice", choices: [{ id: "c1", label: text("Cotton") }], filterable: true },
  { id: "s2", name: text("Weight, g"), type: "number", choices: [], filterable: false },
] as SpecDto[];
const facts: ExportFacts = { language: "en", specs, categories: new Map([["k1", text("Bags")], ["k2", text("", "هدايا")]]) };

const product = {
  id: "p1",
  slug: "tote",
  state: "ready",
  archived: false,
  featured: true,
  title: text("Tote", "شنطة"),
  description: text('Says "hi",\nthen goes'),
  categoryIds: ["k1", "k2", "gone"],
  options: [{ id: "o1", name: text("Size"), values: [{ id: "v1", label: text("S") }, { id: "v2", label: text("M") }] }],
  variants: [
    { id: "a", values: [{ optionId: "o1", valueId: "v1" }], sku: "T-S", price: 12050, salePrice: null, cost: 5, stock: 0, pictureFileId: null },
    { id: "b", values: [{ optionId: "o1", valueId: "v2" }], sku: null, price: null, salePrice: null, cost: null, stock: null, pictureFileId: "f1" },
  ],
  pictures: [{ fileId: "f1", alt: text("") }, { fileId: "f2", alt: text("") }],
  specs: [{ specId: "s1", text: null, number: null, choiceId: "c1" }, { specId: "s2", text: null, number: 0, choiceId: null }],
  buyerFields: [{ id: "b1", label: text("Name to print"), required: true, maxLength: 20 }],
  sections: [{ id: "x", title: text("Care"), content: { en: doc(paragraph("Wash ", "cold")), ar: null } }],
  createdAt: "2026-12-27T00:00:00.000Z",
  updatedAt: "2026-12-27T00:00:00.000Z",
} as unknown as ProductDto;

describe("exporting products", () => {
  it("quotes what needs it, and never lets a text run as a formula", () => {
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    for (const start of ["+", "-", "@", "\t"]) expect(csvCell(`${start}1`)).toBe(`'${start}1`);
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell(null)).toBe("");
    expect(csvCell("شنطة")).toBe("شنطة");
  });

  it("writes a line per variant, with amounts as decimals and what is not given left empty", () => {
    const lines = productLines({ ...product, description: text("Plain"), sections: [] }, facts).trimEnd().split("\r\n").map((line) => line.split(","));
    const header = headerLine(facts).trimEnd().split(",");
    expect(lines).toHaveLength(2);
    const at = (line: string[], column: string) => line[header.indexOf(column)];
    expect(at(lines[0]!, "title_ar")).toBe("شنطة");
    expect(at(lines[0]!, "categories")).toBe("Bags | هدايا");
    expect([at(lines[0]!, "option_1"), at(lines[0]!, "value_1"), at(lines[0]!, "option_2")]).toEqual(["Size", "S", ""]);
    expect([at(lines[0]!, "price"), at(lines[0]!, "sale_price"), at(lines[0]!, "cost"), at(lines[0]!, "stock")]).toEqual(["120.50", "", "0.05", "0"]);
    expect([at(lines[1]!, "value_1"), at(lines[1]!, "sku"), at(lines[1]!, "price"), at(lines[1]!, "stock"), at(lines[1]!, "variant_picture")]).toEqual(["M", "", "", "", "f1"]);
    expect(at(lines[0]!, "pictures")).toBe("f1 | f2");
    // A spec's column carries its value, and a zero is a value.
    expect(at(lines[0]!, "spec: Material")).toBe("Cotton");
    expect(lines[0]!.at(-1)).toBe("0");
  });

  it("writes a product's sections as plain words", () => {
    expect(productLines(product, facts)).toContain('"Care\nWash cold"');
    expect(plainTextOf(doc(paragraph("One"), { type: "bulletList", content: [{ type: "listItem", content: [paragraph("Two")] }] }))).toBe("One\nTwo");
    expect(plainTextOf(null)).toBe("");
  });
});
