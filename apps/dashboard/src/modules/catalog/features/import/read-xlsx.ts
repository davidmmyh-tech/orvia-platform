import { strFromU8, unzipSync } from "fflate";
import { FileError } from "./read-table";

/** Reads an Excel workbook's cells as text, sheet by sheet. Loaded only when one is chosen. */
const MAX_UNPACKED = 150 * 1024 * 1024;
const PARTS = /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/i;
const MAX_COLUMNS = 1000;

export function readXlsx(bytes: Uint8Array): Array<{ name: string; rows: string[][] }> {
  try {
    let unpacked = 0;
    const files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!PARTS.test(name)) return false;
        unpacked += originalSize;
        if (unpacked > MAX_UNPACKED) throw new FileError("too_many_rows");
        return true;
      },
    });
    const xml = (path: string): Document | null => {
      const file = files[path];
      if (!file) return null;
      const doc = new DOMParser().parseFromString(strFromU8(file), "application/xml");
      if (doc.getElementsByTagName("parsererror").length > 0) throw new FileError("unreadable");
      return doc;
    };
    const workbook = xml("xl/workbook.xml");
    if (!workbook) throw new FileError("unreadable");
    const targets = new Map(all(xml("xl/_rels/workbook.xml.rels"), "Relationship").map((each) => [each.getAttribute("Id"), each.getAttribute("Target") ?? ""]));
    const strings = all(xml("xl/sharedStrings.xml"), "si").map(textIn);
    return all(workbook, "sheet").flatMap((sheet) => {
      const target = targets.get(sheet.getAttribute("r:id")) ?? "";
      const doc = xml(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
      return doc ? [{ name: sheet.getAttribute("name") ?? "", rows: rowsOf(doc, strings) }] : [];
    });
  } catch (error) {
    throw error instanceof FileError ? error : new FileError("unreadable");
  }
}

const all = (from: Document | Element | null, name: string): Element[] => (from ? Array.from(from.getElementsByTagNameNS("*", name)) : []);

/** A text's parts joined, without the reading marks some languages put over it. */
const textIn = (node: Element): string =>
  all(node, "t")
    .filter((part) => part.parentElement?.localName !== "rPh")
    .map((part) => part.textContent ?? "")
    .join("");

function rowsOf(doc: Document, strings: readonly string[]): string[][] {
  const rows: string[][] = [];
  for (const row of all(doc, "row")) {
    const at = Number(row.getAttribute("r") ?? rows.length + 1) - 1;
    if (!(at >= 0 && at < 1_100_000)) break;
    const cells: string[] = [];
    for (const cell of Array.from(row.children)) {
      const letters = /^[A-Z]+/.exec(cell.getAttribute("r") ?? "")?.[0];
      const column = letters ? [...letters].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1 : cells.length;
      if (column >= MAX_COLUMNS) continue;
      while (cells.length < column) cells.push("");
      cells[column] = valueOf(cell, strings);
    }
    // A line keeps the number the person sees beside it, so the empty ones above it count.
    while (rows.length < at) rows.push([]);
    rows[at] = cells;
  }
  return rows;
}

function valueOf(cell: Element, strings: readonly string[]): string {
  const type = cell.getAttribute("t");
  if (type === "inlineStr") return textIn(cell);
  const value = Array.from(cell.children).find((child) => child.localName === "v")?.textContent ?? "";
  if (type === "s") return strings[Number(value)] ?? "";
  // A formula that failed has nothing to read.
  if (type === "e") return "";
  if (type === "str" || type === "b" || value === "") return value;
  // 0.1 + 0.2 is stored as 0.30000000000000004: fifteen digits are what the person sees.
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) < 1e15 ? String(Number(number.toPrecision(15))) : value;
}
