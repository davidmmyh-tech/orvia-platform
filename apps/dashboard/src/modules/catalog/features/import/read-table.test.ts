import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { FileError, MAX_ROWS, readCsv, readFile, sheetOf } from "./read-table";

const file = (content: BlobPart, name = "test.csv") => new File([content], name);
const problem = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => (error instanceof FileError ? error.problem : error));

/** The parts of a workbook that are read, as Excel writes them. */
export function workbook(sheets: Array<{ name: string; xml: string }>, strings = "") {
  return zipSync({
    "xl/workbook.xml": strToU8(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, at) => `<sheet name="${sheet.name}" sheetId="${at + 1}" r:id="rId${at + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, at) => `<Relationship Id="rId${at + 1}" Target="worksheets/sheet${at + 1}.xml"/>`).join("")}</Relationships>`),
    "xl/sharedStrings.xml": strToU8(`<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings}</sst>`),
    ...Object.fromEntries(sheets.map((sheet, at) => [`xl/worksheets/sheet${at + 1}.xml`, strToU8(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet.xml}</sheetData></worksheet>`)])),
  });
}

describe("reading a CSV", () => {
  it("reads quoted cells, any of the three separators and any line ends", () => {
    expect(readCsv('a,b\r\n"x, ""y""","two\nlines"\r\n')).toEqual([["a", "b"], ['x, "y"', "two\nlines"]]);
    expect(readCsv("a;b\n1,5;2")).toEqual([["a", "b"], ["1,5", "2"]]);
    expect(readCsv("a\tb\r1\t2")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("finds the header under a title, and keeps each row's line in the file", () => {
    expect(sheetOf("s", [["My price list"], [], ["Name", "Price"], ["Tote", ""], ["", ""], ["Mug", "5"]])).toEqual({
      name: "s",
      columns: [{ name: "Name", sample: "Tote" }, { name: "Price", sample: "5" }],
      rows: [{ line: 4, cells: ["Tote", ""] }, { line: 6, cells: ["Mug", "5"] }],
    });
  });

  it("reads Arabic as Excel saves it, in UTF-8, UTF-16 and the older Arabic encoding", async () => {
    const utf16 = new Uint8Array(new Uint16Array([..."\uFEFFالاسم\nشنطة"].map((char) => char.charCodeAt(0))).buffer);
    const older = new Uint8Array([0xc7, 0xe1, 0xc7, 0xd3, 0xe3, 0x0a, 0xd4, 0xe4, 0xd8, 0xc9]);
    for (const content of ["\uFEFFالاسم\nشنطة", utf16, older]) expect((await readFile(file(content)))[0]).toMatchObject({ columns: [{ name: "الاسم", sample: "شنطة" }] });
  });

  it("says what is wrong with a file it cannot use", async () => {
    expect(await problem(readFile(file("")))).toBe("empty");
    expect(await problem(readFile(file("name,price\n")))).toBe("empty");
    expect(await problem(readFile(file(new Uint8Array([0xd0, 0xcf, 0, 0, 1]), "old.xls")))).toBe("unreadable");
    expect(await problem(readFile(file(new Uint8Array([0x50, 0x4b, 3, 4, 9]), "broken.xlsx")))).toBe("unreadable");
    expect(await problem(readFile(file(`name\n${"a\n".repeat(MAX_ROWS + 1)}`)))).toBe("too_many_rows");
  });
});

describe("reading an Excel workbook", () => {
  it("reads texts, numbers as the person sees them, and cells left out, from each sheet with rows", async () => {
    const bytes = workbook(
      [
        { name: "Empty", xml: "" },
        { name: "Products", xml: '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Price</t></is></c></row><row r="3"><c r="A3" t="s"><v>1</v></c><c r="C3"><v>0.30000000000000004</v></c><c r="D3"><v>6221234567890</v></c><c r="E3" t="e"><v>#REF!</v></c></row>' },
      ],
      "<si><t>Name</t></si><si><r><t>Big </t></r><r><t>tote</t></r></si>",
    );
    expect(await readFile(file(bytes, "products.xlsx"))).toEqual([
      {
        name: "Products",
        columns: [{ name: "Name", sample: "Big tote" }, { name: "", sample: "" }, { name: "Price", sample: "0.3" }, { name: "", sample: "6221234567890" }, { name: "", sample: "" }],
        rows: [{ line: 3, cells: ["Big tote", "", "0.3", "6221234567890", ""] }],
      },
    ]);
  });
});
