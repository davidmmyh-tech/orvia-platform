/**
 * The brand's fonts as files the server can draw text with (docs/features/ai-media.md, Text on a
 * picture). A brand's font is a name (`FONT_CHOICES`); its files ship with the API as the same
 * open-licence packages the stores serve, one WOFF per script (Arabic, Latin) and weight. The
 * image library reads TrueType and OpenType files, not WOFF, so each is unpacked once per process
 * into the temporary folder (a WOFF is the same font with each table deflated: nothing is drawn
 * again or converted by a tool) and made known to the text renderer under its own family name.
 * A font named by hand, or one with no file, has none: the caller draws in the default.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { inflateSync } from "node:zlib";
import sharp from "sharp";

/** The weights text is drawn in: body text and headings. */
export const FONT_WEIGHTS = [400, 700] as const;
export type FontWeight = (typeof FONT_WEIGHTS)[number];
/** The scripts a line may hold: each is its own file of the family, and both are made known together so a line may mix them. */
const SCRIPTS = ["arabic", "latin"] as const;
/** The font text is drawn in when the brand names none, or one with no file: it covers Arabic and Latin. */
export const FONT_DEFAULT = "Noto Sans Arabic";

/** The package a family's files are in, by its name. */
const packageOf = (family: string): string => `@fontsource/${family.trim().toLowerCase().replace(/\s+/g, "-")}`;

/** Where the unpacked files are kept: the temporary folder, under this user's own name for it. A file there is only a copy, made again when it is gone. */
const CACHE = join(tmpdir(), "orvistra-fonts");

/**
 * A WOFF file as the font it wraps (WOFF 1.0, W3C): the same tables, each inflated where it was
 * deflated, behind a table directory written again. Throws when the bytes are not a WOFF.
 */
export function unpackWoff(woff: Buffer): Buffer {
  if (woff.length < 44 || woff.toString("latin1", 0, 4) !== "wOFF") throw new Error("Not a WOFF file");
  const count = woff.readUInt16BE(12);
  const tables = Array.from({ length: count }, (_, index) => {
    const at = 44 + index * 20;
    return { tag: woff.subarray(at, at + 4), offset: woff.readUInt32BE(at + 4), packed: woff.readUInt32BE(at + 8), length: woff.readUInt32BE(at + 12), checksum: woff.readUInt32BE(at + 16) };
  });
  let power = 0;
  while (1 << (power + 1) <= count) power += 1;
  const range = (1 << power) * 16;
  const head = Buffer.alloc(12 + count * 16);
  head.writeUInt32BE(woff.readUInt32BE(4), 0);
  head.writeUInt16BE(count, 4);
  head.writeUInt16BE(range, 6);
  head.writeUInt16BE(power, 8);
  head.writeUInt16BE(count * 16 - range, 10);
  const parts: Buffer[] = [head];
  let offset = head.length;
  for (const [index, table] of tables.entries()) {
    const stored = woff.subarray(table.offset, table.offset + table.packed);
    const data = table.packed < table.length ? inflateSync(stored) : stored;
    if (data.length !== table.length) throw new Error("A WOFF table has the wrong length");
    const at = 12 + index * 16;
    table.tag.copy(head, at);
    head.writeUInt32BE(table.checksum, at + 4);
    head.writeUInt32BE(offset, at + 8);
    head.writeUInt32BE(table.length, at + 12);
    const padding = (4 - (data.length % 4)) % 4;
    parts.push(data, Buffer.alloc(padding));
    offset += data.length + padding;
  }
  return Buffer.concat(parts);
}

/** The WOFF files of a family in one weight, as they ship: one per script it has. Empty: the family has no package here. */
export function fontSources(family: string, weight: FontWeight): string[] {
  let root: string;
  try {
    root = dirname(require.resolve(`${packageOf(family)}/package.json`));
  } catch {
    return [];
  }
  const slug = packageOf(family).split("/")[1]!;
  return SCRIPTS.map((script) => join(root, "files", `${slug}-${script}-${String(weight)}-normal.woff`)).filter((file) => existsSync(file));
}

/** One unpacked file: written beside its final name and moved, so two workers starting together never read half a file. */
async function unpacked(source: string): Promise<string> {
  const woff = await readFile(source);
  const name = `${createHash("sha256").update(woff).digest("hex").slice(0, 16)}.ttf`;
  const target = join(CACHE, name);
  if (existsSync(target)) return target;
  await mkdir(CACHE, { recursive: true });
  const part = `${target}.${String(process.pid)}.part`;
  await writeFile(part, unpackWoff(woff));
  await rename(part, target);
  return target;
}

const known = new Map<string, Promise<boolean>>();

/**
 * Makes a family known to the text renderer in one weight, once per process. Answers whether text
 * can now be drawn in it: false for a family with no file here. The renderer keeps every file it
 * was handed for as long as the process lives, so a line may then name the family alone.
 */
export function knowFont(family: string, weight: FontWeight): Promise<boolean> {
  const key = `${family.trim().toLowerCase()}:${String(weight)}`;
  let ready = known.get(key);
  if (!ready) {
    ready = (async () => {
      const sources = fontSources(family, weight);
      if (sources.length === 0) return false;
      for (const source of sources) {
        const fontfile = await unpacked(source);
        // Drawing one character with the file is how the renderer is handed it.
        await sharp({ text: { text: ".", font: family, fontfile, dpi: 72 } }).raw().toBuffer();
      }
      return true;
    })().catch(() => false);
    known.set(key, ready);
  }
  return ready;
}

/**
 * The family text is drawn in: the one asked for when it has files here, else the default. Both
 * weights are made known. Throws when not even the default can be drawn in (its files are gone, or
 * the renderer refused them): text is then not drawn at all, since the server has no other font
 * and would draw empty boxes; whoever asked keeps the picture without it and says so.
 */
export async function fontToDraw(family: string | null | undefined): Promise<string> {
  for (const name of [family, FONT_DEFAULT]) {
    if (!name || name.trim() === "") continue;
    const ready = await Promise.all(FONT_WEIGHTS.map((weight) => knowFont(name, weight)));
    if (ready.every(Boolean)) return name.trim();
  }
  throw new Error("No font to draw text with");
}
