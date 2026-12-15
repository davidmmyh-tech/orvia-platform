#!/usr/bin/env node
/**
 * Writes the "Code map" section of each feature doc from the code (feature-documentation skill,
 * rule 11). The description of a file is its own header comment: the doc only names the feature's
 * files, where to start, and why it uses each other module.
 *
 *   node docs/scripts/code-map.mjs           writes the sections
 *   node docs/scripts/code-map.mjs --check   fails when one is out of date or a file has no header
 *   node docs/scripts/code-map.mjs --coverage  also lists the feature code that is in no map
 *   node docs/scripts/code-map.mjs --weak      lists files described by a comment that is not their header
 *
 * A doc opts in with a block:
 *
 *   <!-- code-map
 *   start: apps/api/src/modules/core/ai/domain/ai-runner.ts
 *   files:
 *     apps/api/src/modules/core/ai/**
 *     !apps/api/src/modules/core/ai/domain/media-*
 *   uses:
 *     core/entitlements: the hold and the settlement
 *   -->
 *   ...generated...
 *   <!-- /code-map -->
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DOCS = join(ROOT, "docs/features");
const check = process.argv.includes("--check");
const coverage = process.argv.includes("--coverage");
/** Where feature code lives: a source file here belongs in one feature's map. */
const FEATURE_CODE = /^apps\/(api\/src\/(modules\/(core|admin|customer|public)\/[\w-]+\/|infra\/providers\/[\w-]+\/)|(admin|dashboard)\/src\/modules\/)/;
/** Files whose description came from a comment on something else in them (`--weak` lists them). */
const weak = new Map();
/** Every mapped file, with the docs that list it. */
const owners = new Map();

const OPEN = /<!-- code-map\n([\s\S]*?)-->/;
const CLOSE = "<!-- /code-map -->";
const TEST_FILE = /(\.(spec|test|int-spec|e2e-spec|e2e)\.tsx?$)|(^|\/)(test|e2e)\//;
const WRITES = /\.(\w+)\.(create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\(/g;
/** What a file leans on outside its feature: another core module, or a provider capability. */
const USED = [
  [/^@\/modules\/core\/([\w-]+)\//, "core/"],
  [/^@\/infra\/providers\/([\w-]+)\//, "providers/"],
];

const read = (path) => readFileSync(join(ROOT, path), "utf8").replace(/\r\n/g, "\n");
// Tracked and new files; one deleted and not committed yet is still listed by git, so it is left out here.
const tracked = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 })
  .split("\n")
  .filter((file) => file && existsSync(join(ROOT, file)));

/** The Prisma models, by the name the client uses (`aiCall` → `AiCall`). */
const models = new Map(
  tracked
    .filter((path) => /^apps\/api\/prisma\/schema\/.*\.prisma$/.test(path))
    .flatMap((path) => [...read(path).matchAll(/^model (\w+) \{/gm)].map((match) => [match[1][0].toLowerCase() + match[1].slice(1), match[1]])),
);

/** `**` any folders, `*` anything but a slash. */
const toRegExp = (glob) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*")}$`);

function parseConfig(text, doc) {
  const config = { start: null, files: [], uses: new Map() };
  let section = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("start:")) config.start = line.slice(6).trim();
    else if (line === "files:" || line === "uses:") section = line.slice(0, -1);
    else if (section === "files") config.files.push(line);
    else if (section === "uses") {
      const at = line.indexOf(":");
      if (at < 0) throw new Error(`${doc}: a "uses" line is "<module>: <why>", got "${line}"`);
      config.uses.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
    } else throw new Error(`${doc}: unknown code-map line "${line}"`);
  }
  return config;
}

const clean = (comment) =>
  comment
    .replace(/^\/\*+|\*+\/$/g, "")
    .split("\n")
    .map((line) => line.replace(/^\s*\*? ?/, "").trimEnd());

/** Up to two sentences of the comment's first paragraph, on one line. */
function summary(comment) {
  const lines = clean(comment);
  const first = [];
  for (const line of lines) {
    if (!line.trim()) {
      if (first.length) break;
      continue;
    }
    if (line.trim().startsWith("@")) break;
    first.push(line.trim());
  }
  const text = first.join(" ").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
  const sentences = text.match(/.*?\.(?=\s|$)/g) ?? [text];
  // Two sentences when they are short; one long sentence is enough for a table cell.
  const two = sentences.slice(0, 2).join("").trim();
  return two.length <= 220 ? two : sentences[0].trim();
}

/**
 * A file's header comment: the block comment that opens the file, or stands alone under its
 * imports; else the doc comment on the declaration named after the file; else on a class, a
 * function, a constant or a type, in that order.
 */
function header(path, source) {
  const top = source.match(/^\s*(\/\*[\s\S]*?\*\/)/);
  if (top) return summary(top[1]);
  weak.delete(path);
  const stem = path.split("/").at(-1).replace(/\.(tsx?|mjs)$/, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
  const KIND = { class: 20, function: 15, const: 10, enum: 5, interface: 5, type: 5 };
  let best = null;
  for (const match of source.matchAll(/^\/\*\*[\s\S]*?\*\/\n/gm)) {
    // What the comment is on: the next declaration at the left margin, past decorators and line comments.
    const code = source.slice(match.index + match[0].length).match(/^(?:export |const |function |class |async |abstract |type |interface |enum ).*/m)?.[0] ?? "";
    const declared = code.match(/^(?:export )?(?:default )?(?:abstract )?(?:async )?(class|function|const|interface|type|enum)\*? (\w+)/);
    const name = (declared?.[2] ?? "").toLowerCase();
    // A comment on a list of re-exports ("Public surface") says nothing about the file.
    // A comment that stands alone above the file's first declaration (after the imports) is its header.
    // (Also the comment above a script's first statement, which declares nothing.)
    const alone = (source.startsWith("\n", match.index + match[0].length) || !declared) && !/^(?:export |const |function |class |type |interface |enum )/m.test(source.slice(0, match.index));
    const score = alone ? 200 : !declared ? -1 : (name === stem ? 100 : 0) + (name && (stem.includes(name) || name.includes(stem)) ? 50 : 0) + KIND[declared[1]];
    if (score >= 0 && (!best || score > best.score)) best = { score, comment: match[0].trimEnd() };
  }
  // Nothing in the file is about the file itself: the description is a guess, listed by --weak.
  if (best && best.score < 20) weak.set(path, summary(best.comment));
  return best ? summary(best.comment) : null;
}

/** Files of one folder sit in one table; a `features/` folder is one table for all its features. */
function groupOf(path) {
  const at = path.indexOf("/features/");
  return at >= 0 ? path.slice(0, at + "/features".length) : dirname(path);
}

function generate(config) {
  const problems = [];
  const include = config.files.filter((glob) => !glob.startsWith("!")).map(toRegExp);
  const exclude = config.files.filter((glob) => glob.startsWith("!")).map((glob) => toRegExp(glob.slice(1)));
  const all = tracked.filter((path) => include.some((re) => re.test(path)) && !exclude.some((re) => re.test(path))).sort();
  if (!all.length) problems.push("no file matches its `files`");
  const tests = all.filter((path) => TEST_FILE.test(path));
  const files = all.filter((path) => !TEST_FILE.test(path) && /\.(tsx?|mjs|prisma)$/.test(path));

  /** The feature's own modules: what it imports from them is not a "use". */
  const own = new Set(files.flatMap((path) => [path.match(/modules\/core\/([\w-]+)\//)?.[1] && `core/${path.match(/modules\/core\/([\w-]+)\//)[1]}`, path.match(/infra\/providers\/([\w-]+)\//)?.[1] && `providers/${path.match(/infra\/providers\/([\w-]+)\//)[1]}`]).filter(Boolean));
  const used = new Map();
  const groups = new Map();
  let startLine = null;

  for (const path of files) {
    const source = read(path);
    const what = path.endsWith(".prisma") ? summary(source.match(/^(?:\/\/\/?.*\n)+/)?.[0].replace(/^\/\/\/? ?/gm, "") ?? "") || null : header(path, source);
    if (!what) problems.push(`no header comment: ${path}`);
    const writes = [...new Set([...source.matchAll(WRITES)].map((match) => models.get(match[1])).filter(Boolean))].sort();
    for (const match of source.matchAll(/import (?:type )?\{([^}]*)\} from "([^"]+)"/g)) {
      for (const [pattern, prefix] of USED) {
        const name = match[2].match(pattern)?.[1];
        if (!name || own.has(prefix + name)) continue;
        // A Nest module imported by another is wiring, not a use: what is used shows where it is injected.
        const items = match[1].split(",").map((item) => item.trim().replace(/^type /, "").split(" as ")[0]).filter((item) => item && !item.endsWith("Module"));
        if (!items.length) continue;
        const names = used.get(prefix + name) ?? used.set(prefix + name, new Set()).get(prefix + name);
        for (const item of items) names.add(item);
      }
    }
    const group = groupOf(path);
    (groups.get(group) ?? groups.set(group, []).get(group)).push({ name: relative(group, path).replaceAll("\\", "/"), what: what ?? "", writes });
    if (path === config.start) startLine = what;
  }

  if (!config.start) problems.push("no `start:` line");
  else if (!files.includes(config.start)) problems.push(`\`start\` is not one of its files: ${config.start}`);
  for (const name of used.keys()) if (!config.uses.has(name)) problems.push(`no reason under \`uses\` for ${name} (it imports ${[...used.get(name)].sort().join(", ")})`);
  for (const name of config.uses.keys()) if (!used.has(name)) problems.push(`\`uses\` names ${name}, which no file imports`);

  const out = ["_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._", ""];
  out.push(`**Start here:** \`${config.start}\`${startLine ? `. ${startLine}` : ""}`, "");
  for (const [group, rows] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const anyWrites = rows.some((row) => row.writes.length);
    out.push(`**\`${group}/\`**`, "", anyWrites ? "| File | What it is for | Writes |" : "| File | What it is for |", anyWrites ? "| --- | --- | --- |" : "| --- | --- |");
    for (const row of rows) out.push(`| \`${row.name}\` | ${row.what} |${anyWrites ? ` ${row.writes.map((name) => `\`${name}\``).join(", ")} |` : ""}`);
    out.push("");
  }
  if (used.size) {
    out.push("**Uses**", "", "| Module | Why | What |", "| --- | --- | --- |");
    for (const name of [...used.keys()].sort()) out.push(`| \`${name}\` | ${config.uses.get(name) ?? ""} | ${[...used.get(name)].sort().map((item) => `\`${item}\``).join(", ")} |`);
    out.push("");
  }
  if (tests.length) out.push("**Tests**", "", ...tests.map((path) => `- \`${path}\``), "");
  return { text: out.join("\n").trimEnd(), problems, files };
}

const docs = readdirSync(DOCS, { recursive: true }).map((name) => String(name).replaceAll("\\", "/")).filter((name) => name.endsWith(".md") && !name.startsWith("_"));
let failed = false;
let written = 0;
for (const name of docs) {
  const path = join(DOCS, name);
  const raw = readFileSync(path, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const text = raw.replace(/\r\n/g, "\n");
  const open = text.match(OPEN);
  if (!open) continue;
  const end = text.indexOf(CLOSE, open.index);
  if (end < 0) throw new Error(`${name}: no ${CLOSE}`);
  const { text: section, problems, files } = generate(parseConfig(open[1], name));
  for (const file of files) (owners.get(file) ?? owners.set(file, []).get(file)).push(name);
  for (const problem of problems) console.error(`docs/features/${name}: ${problem}`);
  if (problems.length) failed = true;
  const next = `${text.slice(0, open.index + open[0].length)}\n${section}\n${text.slice(end)}`;
  if (next === text) continue;
  if (check) {
    console.error(`docs/features/${name}: the code map is out of date; run \`pnpm docs:code-map\``);
    failed = true;
  } else if (!problems.length) {
    writeFileSync(path, next.replace(/\n/g, eol));
    written += 1;
    console.log(`docs/features/${name}: code map written`);
  }
}
for (const [file, names] of owners) {
  if (names.length < 2) continue;
  console.error(`${file}: in more than one code map (${names.join(", ")}); it belongs to the feature that owns it`);
  failed = true;
}
if (process.argv.includes("--weak")) console.log([...weak].sort().map(([path, text]) => `${path}\n    ${text}`).join("\n"));
if (coverage) {
  const unmapped = tracked.filter((path) => FEATURE_CODE.test(path) && /\.tsx?$/.test(path) && !TEST_FILE.test(path) && !owners.has(path));
  console.log(unmapped.length ? `In no code map (${unmapped.length}):\n${unmapped.map((path) => `  ${path}`).join("\n")}` : "Every feature file is in a code map.");
}
if (failed) process.exit(1);
if (!check && !written) console.log("Code maps are up to date.");
