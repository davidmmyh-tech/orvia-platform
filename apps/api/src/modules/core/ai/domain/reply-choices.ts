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
  "When you need the person to choose before you can go on, ask one question only, and end your reply with the options: each on its own line starting with \">> \", two to five of them, a few words each, in the language of your reply.",
  "Use those lines only for a choice the person makes, at the very end of the reply. Do not ask for anything the brief already says (for example where to send people).",
].join("\n");

/** A reply's text without its closing options, and the options. A reply that does not end with a valid set keeps its text whole. */
export function splitChoices(content: string): { text: string; choices: string[] } {
  const lines = content.replace(/\s+$/, "").split("\n");
  const choices: string[] = [];
  let end = lines.length;
  while (end > 0) {
    const line = lines[end - 1]!.trim();
    if (line === "") {
      end -= 1;
      continue;
    }
    if (!line.startsWith(MARK)) break;
    choices.unshift(line.slice(MARK.length).replace(/^[\s>]+/, "").replace(/\*\*/g, "").trim());
    end -= 1;
  }
  const text = lines.slice(0, end).join("\n").trimEnd();
  const valid = choices.length >= CHOICES_MIN && choices.length <= CHOICES_MAX && choices.every((choice) => choice.length > 0 && choice.length <= CHOICE_MAX_LENGTH) && new Set(choices).size === choices.length && text !== "";
  return valid ? { text, choices } : { text: content, choices: [] };
}
