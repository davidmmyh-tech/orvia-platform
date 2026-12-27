/**
 * A person's file as a table (commerce/catalog.md, Importing products): its columns with an
 * example of what is in them, and its rows with the line each has in the file. The file is read
 * in the browser and never uploaded; what the rows mean is the API's to say.
 */
export interface TableColumn {
  name: string;
  /** The first cell under it that is not empty. */
  sample: string;
}
export interface TableRow {
  line: number;
  cells: string[];
}
export interface Sheet {
  name: string;
  columns: TableColumn[];
  rows: TableRow[];
}

/** Mirror the API's bounds (product-import-rules.ts, IMPORT_MAX_ROWS and IMPORT_CELL_MAX), so the person hears it before sending. */
export const MAX_ROWS = 5000;
const CELL_MAX = 20_000;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_TYPES = [".csv", ".tsv", ".txt", ".xlsx"];

export type FileProblem = "unreadable" | "empty" | "too_many_rows";
export class FileError extends Error {
  constructor(readonly problem: FileProblem) {
    super(problem);
  }
}

/** The sheets of a file that hold rows; a CSV has one. */
export async function readFile(file: File): Promise<Sheet[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // By its content, not its name: every spreadsheet of this kind is a ZIP, which opens with "PK".
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const tables = zipped ? (await import("./read-xlsx")).readXlsx(bytes) : [{ name: file.name, rows: readCsv(decode(bytes)) }];
  const sheets = tables.flatMap(({ name, rows }) => sheetOf(name, rows) ?? []);
  if (sheets.length === 0) throw new FileError("empty");
  const fitting = sheets.filter((sheet) => sheet.rows.length <= MAX_ROWS);
  if (fitting.length === 0) throw new FileError("too_many_rows");
  return fitting;
}

/** UTF-8, UTF-16 where it says so, else what an older Arabic Excel saves. A file that is none of them is not text. */
export function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  if (bytes.subarray(0, 4096).includes(0)) throw new FileError("unreadable");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1256").decode(bytes);
  }
}

/** The rows of a CSV: quoted cells may hold the separator, a new line or a doubled quote. */
export function readCsv(text: string): string[][] {
  const separator = separatorOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else quoted = false;
    } else if (char === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (char === separator) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[at + 1] === "\n") at += 1;
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length > 0) rows.push([...row, cell]);
  return rows;
}

/** The mark the first line that has one uses most, outside quotes. */
function separatorOf(text: string): string {
  const counts = new Map([[",", 0], [";", 0], ["\t", 0]]);
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (counts.has(char)) counts.set(char, counts.get(char)! + 1);
    else if (char === "\n" && [...counts.values()].some((count) => count > 0)) break;
  }
  return [...counts].reduce((best, each) => (each[1] > best[1] ? each : best))[0];
}

const filled = (cells: readonly string[]): number => cells.filter((cell) => cell && cell.trim() !== "").length;

/** Its header is the first line with two cells or more (a title may stand above it), or the first with any. Null with no rows under it. */
export function sheetOf(name: string, table: readonly string[][]): Sheet | null {
  let header = table.findIndex((cells) => filled(cells) > 1);
  if (header < 0) header = table.findIndex((cells) => filled(cells) > 0);
  if (header < 0) return null;
  const rows = table
    .map((cells, at) => ({ line: at + 1, cells: cells.map((cell) => cell.trim().slice(0, CELL_MAX)) }))
    .slice(header + 1)
    .filter(({ cells }) => filled(cells) > 0);
  if (rows.length === 0) return null;
  const width = Math.max(table[header]!.length, ...rows.slice(0, 200).map(({ cells }) => cells.length));
  const columns = Array.from({ length: width }, (_, at) => ({
    name: (table[header]![at] ?? "").trim(),
    sample: rows.find(({ cells }) => (cells[at] ?? "") !== "")?.cells[at] ?? "",
  }));
  return { name, columns, rows };
}
