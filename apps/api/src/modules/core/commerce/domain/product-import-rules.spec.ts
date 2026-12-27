import type { ProductDto, SpecDto } from "./catalog.dto";
import { headerLine, productLines } from "./product-export-rules";
import { batchesOf, fieldProblems, IMPORT_BATCH_PRODUCTS, IMPORT_BATCH_ROWS, type ImportFacts, type ImportField, readMoney, readNumber, readProducts, readStock, wordsOf } from "./product-import-rules";

const text = (en: string, ar = "") => ({ en, ar });
const facts: ImportFacts = {
  languages: ["en", "ar"],
  defaultLanguage: "en",
  textInAll: false,
  categories: [{ id: "bags", name: text("Bags", "شنط") }, { id: "gifts", name: text("Gifts, cards") }],
  specs: [
    { id: "material", type: "choice", choices: [{ id: "cotton", label: text("Cotton", "قطن") }] },
    { id: "weight", type: "number", choices: [] },
    { id: "care", type: "text", choices: [] },
  ],
};
/** Columns by field, in order; rows as cells. Lines start at 2, under the header. */
const read = (columns: string[], rows: string[][], defaults: Record<string, string> = {}, with_: ImportFacts = facts) => {
  const fields: ImportField[] = columns.map((field, column) => ({ field, column, ...(defaults[field] ? { default: defaults[field] } : {}) }));
  for (const [field, value] of Object.entries(defaults)) if (!columns.includes(field)) fields.push({ field, default: value });
  return readProducts(fields, rows.map((cells, at) => ({ line: at + 2, cells })), with_);
};
const rules = (answer: ReturnType<typeof read>) => answer.problems.map((problem) => `${String(problem.line)}:${problem.field}:${problem.rule}`);

describe("reading numbers", () => {
  it.each([
    ["120", "120"], ["120.5", "120.5"], ["1,250", "1250"], ["1,250.50", "1250.50"], ["1.250,50", "1250.50"], ["12,50", "12.50"], ["1.250.000", "1250000"],
    ["١٢٠٫٥٠", "120.50"], ["١٬٢٥٠", "1250"], ["1 250", "1250"], ["-3", "-3"],
  ])("reads %s", (written, number) => expect(readNumber(written)).toBe(number));
  it.each(["", "abc", "12-15", "1,2,3", "0,250", "1,25,000", "1.2.3", "12."])("does not guess at %s", (written) => expect(readNumber(written)).toBeNull());

  it("reads an amount in pounds and refuses what it would have to round, convert or guess", () => {
    for (const written of ["250", "250 EGP", "EGP 250.00", "250 جنيه", "٢٥٠ ج.م", "L.E. 250", "E£250"]) expect(readMoney(written)).toEqual({ value: 25000 });
    expect(readMoney("0")).toEqual({ value: 0 });
    expect(readMoney("$20")).toEqual({ rule: "currency" });
    expect(readMoney("20 ريال")).toEqual({ rule: "currency" });
    expect(readMoney("12.505")).toEqual({ rule: "decimals" });
    expect(readMoney("-5")).toEqual({ rule: "negative" });
    expect(readMoney("ask us")).toEqual({ rule: "not_a_number" });
    expect(readMoney("99999999999")).toEqual({ rule: "too_big" });
  });
  it("reads stock as whole units", () => {
    expect(readStock("1,250")).toEqual({ value: 1250 });
    expect(readStock("5.0")).toEqual({ value: 5 });
    expect(readStock("5.5")).toEqual({ rule: "decimals" });
    expect(readStock("in stock")).toEqual({ rule: "not_a_number" });
  });
});

describe("reading products from a file", () => {
  it("makes a product of each row, fills empty cells with the default, and says which are ready", () => {
    const { products, problems } = read(["title_en", "price"], [["Tote", "120"], ["Mug", ""], ["  ", ""]], { price: "99", stock: "10", categories: "Bags" });
    expect(problems).toEqual([]);
    expect(products.map((product) => [product.title.en, product.variants[0]!.price, product.variants[0]!.stock, product.ready, product.categoryIds])).toEqual([
      ["Tote", 12000, 10, true, ["bags"]],
      ["Mug", 9900, 10, true, ["bags"]],
    ]);
    expect(read(["title_en"], [["Tote"]]).products[0]).toMatchObject({ ready: false, options: [], variants: [{ price: null, stock: null, sku: null }] });
  });

  it("puts rows with the same name together when the file has options, and cells left empty under them", () => {
    const { products, problems } = read(["title_en", "value_1", "value_2", "stock"], [["Tee", "S", "Red", "1"], ["Tee", "M", "Red", "2"], ["", "S", "أزرق", "3"], ["Mug", "", "", "4"]], { option_1: "Size", option_2: "Colour" });
    expect(problems).toEqual([]);
    expect(products).toHaveLength(2);
    expect(products[0]).toMatchObject({ lines: [2, 3, 4], options: [{ name: text("Size"), values: [text("S"), text("M")] }, { name: text("Colour"), values: [text("Red"), text("", "أزرق")] }] });
    expect(products[0]!.variants.map((variant) => variant.values)).toEqual([[0, 0], [1, 0], [0, 1]]);
    expect(products[1]).toMatchObject({ options: [], variants: [{ stock: 4 }] });
  });

  it("reads another shop's file: texts on the first row, rows that are only a picture, no options, an old price", () => {
    const { products, problems } = read(
      ["product", "title_en", "description_en", "option_1", "value_1", "price", "compare_price"],
      [["tee", "Tee", "<p>Soft &amp; <b>light</b></p>", "Size", "S", "80", "100"], ["tee", "", "", "", "M", "80", ""], ["tee", "", "", "", "", "", ""], ["mug", "Mug", "", "Title", "Default Title", "50", "0"]],
    );
    expect(problems).toEqual([]);
    expect(products[0]).toMatchObject({ description: text("Soft & light"), variants: [{ price: 10000, salePrice: 8000 }, { price: 8000, salePrice: null }] });
    expect(products[1]).toMatchObject({ options: [], variants: [{ price: 5000, salePrice: null }] });
    expect(wordsOf("a < b")).toBe("a < b");
    expect(wordsOf("<style>p{color:red}</style><p>Hi</p>").trim()).toBe("Hi");
  });

  it("leaves a product out whole when something in it is wrong, and says where", () => {
    const answer = read(
      ["title_en", "price", "sale_price", "sku"],
      [["", "1", "", ""], ["A", "ask", "", "X"], ["B", "10", "10", ""], ["C", "10", "", "X"], ["D", "", "5", ""], ["E", "1", "", ""], ["e", "2", "", ""], ["F", "3", "", "F1"]],
    );
    expect(rules(answer)).toEqual(["2:title_en:required", "3:price:not_a_number", "4:sale_price:under_price", "5:sku:repeated", "6:price:required", "8:product:repeated"]);
    expect(answer.leftOut).toBe(6);
    expect(answer.products.map((product) => product.title.en)).toEqual(["E", "F"]);
    // A default that is wrong is said once, not once a row.
    expect(rules(read(["title_en"], [["A"], ["B"]], { price: "cheap" }))).toEqual(["0:price:not_a_number"]);
  });

  it("asks for what tells a product's rows apart", () => {
    expect(rules(read(["product", "price"], [["a", "1"]]))).toEqual(["2:title_en:required"]);
    expect(rules(read(["product", "title_en", "price"], [["a", "A", "1"], ["a", "A", "2"]]))).toEqual(["3:product:no_options"]);
    expect(rules(read(["title_en", "value_1"], [["A", "S"], ["A", "M"]]))).toEqual(["2:option_1:required"]);
    expect(rules(read(["title_en", "value_1", "sku"], [["A", "S", "1"], ["A", "s", "2"], ["A", "", "3"]], { option_1: "Size" }))).toEqual(["3:value_1:repeated", "4:value_1:required"]);
  });

  it("knows the store's categories and specs in either language, and names the categories to make", () => {
    const { products, problems } = read(
      ["title_en", "categories", "spec:material", "spec:weight", "spec:care"],
      [["A", "شنط | New one", "قطن", "250", "اغسله بارد"], ["B", "Gifts, cards", "", "", ""], ["C", "new ONE; Other", "Silk", "heavy", ""]],
    );
    expect(products[0]).toMatchObject({ categoryIds: ["bags"], newCategories: ["New one"], specs: { material: "cotton", weight: 250, care: text("", "اغسله بارد") } });
    expect(products[1]).toMatchObject({ categoryIds: ["gifts"], newCategories: [] });
    expect(problems.map((problem) => `${problem.field}:${problem.rule}`)).toEqual(["spec:material:not_a_choice", "spec:weight:not_a_number"]);
  });

  it("refuses fields it does not know, twice the same, or a default that would make every product one", () => {
    expect(fieldProblems([{ field: "colour" }, { field: "price" }, { field: "price" }, { field: "sku", default: "X" }, { field: "spec:weight" }, { field: "spec:gone" }], facts.specs).map((problem) => `${problem.field}:${problem.rule}`)).toEqual(["fields.0:unknown", "fields.2:repeated", "fields.3:column_only", "fields.5:unknown"]);
  });

  it("knows a product again by its column, or by its name and SKU", () => {
    const identity = (columns: string[], row: string[]) => read(columns, [row]).products[0]!.identity;
    expect(identity(["product", "title_en"], ["A1", "Tote"])).toBe(identity(["product", "title_en"], ["a1", "Tote bag"]));
    expect(identity(["title_en", "price"], ["Tote", "1"])).toBe(identity(["title_en", "price"], ["tote ", "2"]));
    expect(identity(["title_en", "sku"], ["Tote", "1"])).not.toBe(identity(["title_en", "sku"], ["Tote", "2"]));
  });

  it("divides them in batches a product is never split over, which read the same alone", () => {
    const many = Array.from({ length: IMPORT_BATCH_PRODUCTS + 1 }, (_, at) => ({ lines: [at] }));
    expect(batchesOf(many).map((batch) => batch.length)).toEqual([IMPORT_BATCH_PRODUCTS, 1]);
    const big = { lines: Array.from({ length: IMPORT_BATCH_ROWS + 5 }, (_, at) => at) };
    expect(batchesOf([{ lines: [1] }, big, { lines: [2] }])).toHaveLength(3);
  });

  it("reads back what the store exports", () => {
    const specs = [{ id: "material", name: text("Material"), type: "choice", choices: [{ id: "cotton", label: text("Cotton", "قطن") }], filterable: true }] as SpecDto[];
    const product = {
      id: "p1", slug: "tote", state: "ready", archived: false, featured: false, title: text("-Tote", "شنطة"), description: text("Plain"), categoryIds: ["bags"],
      options: [{ id: "o", name: text("Size"), values: [{ id: "s", label: text("S") }, { id: "m", label: text("M") }] }],
      variants: [
        { id: "a", values: [{ optionId: "o", valueId: "s" }], sku: "T-S", price: 12050, salePrice: 10000, cost: 5, stock: 0, pictureFileId: null },
        { id: "b", values: [{ optionId: "o", valueId: "m" }], sku: null, price: 12050, salePrice: null, cost: null, stock: 3, pictureFileId: null },
      ],
      pictures: [], specs: [{ specId: "material", text: null, number: null, choiceId: "cotton" }], buyerFields: [], sections: [], createdAt: "", updatedAt: "",
    } as unknown as ProductDto;
    const exportFacts = { language: "en" as const, specs, categories: new Map([["bags", text("Bags")]]) };
    const header = headerLine(exportFacts).trimEnd().split(",");
    const names: Record<string, string> = { product: "product_id", slug: "address", "spec:material": "spec: Material" };
    const same = ["title_en", "title_ar", "description_en", "categories", "option_1", "value_1", "sku", "price", "sale_price", "cost", "stock"];
    const fields = [...Object.keys(names), ...same].map((field) => ({ field, column: header.indexOf(names[field] ?? field) }));
    const rows = productLines(product, exportFacts).trimEnd().split("\r\n").map((line, at) => ({ line: at + 2, cells: line.split(",") }));
    const answer = readProducts(fields, rows, facts);
    expect(answer.problems).toEqual([]);
    expect(answer.products).toMatchObject([{ slug: "tote", title: product.title, categoryIds: ["bags"], specs: { material: "cotton" }, options: [{ values: [text("S"), text("M")] }], variants: [{ sku: "T-S", price: 12050, salePrice: 10000, cost: 5, stock: 0 }, { sku: null, price: 12050, salePrice: null, stock: 3 }] }]);
  });
});
