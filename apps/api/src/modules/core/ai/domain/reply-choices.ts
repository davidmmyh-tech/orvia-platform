/**
 * Answers a person picks with one click (docs/features/ai-and-chat.md, Quick answers): when the
 * team needs a choice, it ends its reply with the options, each on a line of its own after `>>`.
 * The API takes those lines off the reply and answers them as `choices`; the stored reply keeps
 * them, so the model reads its own question as it wrote it. A question that comes without any is
 * given its options by one more call (`asksWithoutChoices`, `choicesTurn`). Pure, so each rule is
 * tested alone.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";


/** What starts an option's line. */
const MARK = ">>";
/** Fewer than two is not a choice; more than this is a list, not buttons. */
export const CHOICES_MIN = 2;
export const CHOICES_MAX = 5;
/** The longest option that still reads as a button, in characters. */
export const CHOICE_MAX_LENGTH = 80;

/** Said to the model in every chat: how to ask when it needs a choice. Fixed text, so system turns stay cacheable. */
export const CHOICES_NOTE = [
  "Ask only when you need the person's choice, one question at most. Every question you ask, and every set of ideas you give to pick from, ends your reply with answers to pick: each on its own line starting with \">> \", two to five of them, a few words each (80 characters at most), in the language of your reply. Never ask without them.",
  "Each is a whole answer the person could have typed, different from the others, and drawn from this business where you can. The person can always type their own answer, so never write an option such as \"something else\". When what you need is a fact only they know, the options are likely samples of it (an offer's terms: \"10% off everything\", \"Free delivery this week\"): samples to pick from, true only once they pick one, never said as facts. When it is something they must send or a detail you cannot guess (a photo, a phone number), the options are the ways to go on (\"I'll send a photo now\", \"Go on without a picture\"), never a made-up detail.",
  "Use those lines only for what the person picks, at the very end of the reply, with nothing after them. Do not ask for anything the brief already says (for example where to send people). A reply that proposes work asks nothing and has no options: its card has the button to say yes, and is where a choice is changed.",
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

/** A question mark that ends a question, not one inside a link's address. */
const ASKS = /[?\u061F](?=[\s"'\u201D\u00BB)*_]|$)/;
/** A line of a list, or an option: what stands under a question, never the question. */
const LISTED = /^(?:[-*\u2022]|\d+[.)])\s/;

/** Whether a reply ends by asking the person something and gives no answers to pick: its last line of prose holds a question. */
export function asksWithoutChoices(content: string): boolean {
  if (splitChoices(content).choices.length > 0) return false;
  const last = content.split("\n").findLast((line) => line.trim() !== "" && !marked(line).startsWith(MARK) && !LISTED.test(line.trim()));
  return last !== undefined && ASKS.test(last);
}

/** Said once to a model that asked without giving answers to pick. */
export const choicesTurn = (): TextTurn => ({
  role: "user",
  content: `[From the system, not from the person] Your last answer asks the person something and gives no answers to pick from. Write only those answers now, for that question: ${String(CHOICES_MIN)} to ${String(CHOICES_MAX)} lines, each starting with ">> ", a few words each, in the language of your question, as you were told to write them. Nothing before them and nothing after.`,
});

/** The reply with the answers written for it at its end, as if it had been written so; null when what was written makes no set of buttons. */
export function withChoices(content: string, written: string): string | null {
  const { choices } = splitChoices(`?\n${written}`);
  return choices.length === 0 ? null : `${splitChoices(content).text}\n\n${choices.map((choice) => `${MARK} ${choice}`).join("\n")}`;
}
