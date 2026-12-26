/**
 * Answers a person picks with one click (docs/features/ai-and-chat.md, Quick answers): when the
 * team needs a choice, it ends its reply with the options, each on a line of its own after `>>`.
 * The API takes those lines off the reply and answers them as `choices`; the stored reply keeps
 * them, so the model reads its own question as it wrote it. Pure, so each rule is tested alone.
 */

/** What starts an option's line. */
const MARK = ">>";
/** Fewer than two is not a choice; more than this is a list, not buttons. */
export const CHOICES_MIN = 2;
export const CHOICES_MAX = 5;
/** The longest option that still reads as a button, in characters. */
export const CHOICE_MAX_LENGTH = 80;

/** Said to the model in every chat: how to ask when it needs a choice. Fixed text, so system turns stay cacheable. */
export const CHOICES_NOTE = [
  "Only when you cannot go on without the person's choice, ask one question, and end your reply with the options: each on its own line starting with \">> \", two to five of them, a few words each, in the language of your reply.",
  "Use those lines only for a choice the person makes, at the very end of the reply, with nothing after them. Do not ask for anything the brief already says (for example where to send people). Never offer an option that only says yes to work you propose: its card has the button for that.",
].join("\n");

/** A line without what stands before its mark: a model escapes the first `>` at times, as Markdown would have it (`\\>> ...`, seen 2026-12-26). */
const marked = (line: string): string => line.trim().replace(/^(?:\\\s*)?(?=>)|^\\$/, "");

/** While a reply streams: where its first option's line starts, or could; what comes before it can be shown. The options are buttons once the reply is whole. */
export function choiceStart(soFar: string): number {
  let at = 0;
  for (const line of soFar.split("\n")) {
    const said = marked(line);
    if (said.startsWith(MARK) || (line.trim() !== "" && (said === ">" || said === "") && at + line.length === soFar.length)) return at;
    at += line.length + 1;
  }
  return soFar.length;
}

/**
 * A reply's text without its last set of options, and the options. The set is the last lines that
 * start with `>>`; words written after them (seen 2026-12-26) stay in the text. Lines that make no
 * set of buttons (one alone, too many, one too long to be a button) are shown as an ordinary list:
 * the mark itself is never the person's to see.
 */
export function splitChoices(content: string): { text: string; choices: string[] } {
  const lines = content.replace(/\s+$/, "").split("\n");
  if (!lines.some((line) => marked(line).startsWith(MARK))) return { text: content, choices: [] };
  const option = (line: string): string | null => (marked(line).startsWith(MARK) ? marked(line).slice(MARK.length).replace(/^[\s>]+/, "").replace(/\*\*/g, "").trim() : null);
  const last = lines.findLastIndex((line) => option(line) !== null);
  let first = last;
  while (first > 0 && (option(lines[first - 1]!) !== null || lines[first - 1]!.trim() === "")) first -= 1;
  const choices = lines.slice(first, last + 1).flatMap((line) => option(line) ?? []);
  const rest = [...lines.slice(0, first), ...lines.slice(last + 1)];
  const valid = choices.length >= CHOICES_MIN && choices.length <= CHOICES_MAX && choices.every((choice) => choice.length > 0 && choice.length <= CHOICE_MAX_LENGTH) && new Set(choices).size === choices.length && rest.some((line) => line.trim() !== "" && option(line) === null);
  const listed = (from: readonly string[]) => from.flatMap((line) => { const said = option(line); return said === null ? [line] : said === "" ? [] : [`- ${said}`]; }).join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
  return valid ? { text: listed(rest), choices } : { text: listed(lines), choices: [] };
}
