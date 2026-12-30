/**
 * How the Team chat proposes work (docs/features/ai-and-chat.md, Proposals): the model ends an
 * answer with one fenced block that holds the work, an item per role; our code takes the block off
 * what is shown, checks each item with the schema of its kind (work-rules.ts), and keeps the work
 * as one card the person confirms. Nothing is made before they do. Pure: no database and no model.
 */
import { WORK_ITEMS_MAX, WORK_KIND } from "./work-rules";

/** A proposal block opens with this, then the kind, then JSON, and closes with three backticks. */
export const PROPOSAL_FENCE = "```proposal";
/** The most blocks read from one answer. It is told to write one; what it wrote in several is read as one work. */
export const PROPOSALS_PER_ANSWER = 3;

export interface ProposalKindInfo {
  kind: string;
  /** For the model: what confirming its item does, and the JSON it writes for it. */
  about: string;
  /**
   * Texts its words name and do not say (a video's storyboard, what is put on a piece), which
   * other kinds name too: each is said once in the note, before the kinds, however many of the
   * kinds offered share it. So a kind is whole also when it is the only one offered.
   */
  shared?: readonly SharedText[];
}

/** A text several kinds of work lean on. `key`: what makes it one text, so it is said once. */
export interface SharedText {
  key: string;
  text: string;
}

/** Why a block gave no JSON to read: it is not one, or the answer ended inside it. */
export type UnreadBlock = "not_json" | "cut";

export interface WrittenProposal {
  kind: string;
  /** The JSON as written, parsed. Checked by the kind's schema afterwards. */
  payload: unknown;
}

/**
 * What the model is told about handing work over: first what is needed and an idea or two in
 * words, then the work as one block, an item for each role that has something to do, of the kinds
 * it may propose. Fixed for a set of kinds, so the system turn stays cacheable.
 */
export function proposalNote(kinds: readonly ProposalKindInfo[]): string {
  if (kinds.length === 0) return "";
  // Each shared text once, in the order the kinds first name it.
  const shared = [...new Map(kinds.flatMap((kind) => kind.shared ?? []).map((each) => [each.key, each.text])).values()];
  return [
    "You do not make the work: you hand it over. When the person asks for work your team makes, first draft it with them in words, the idea and its format, with no block. Only once they are happy with that draft, or tell you outright to propose or start now, say in a line or two what you are handing over and end the answer with the work as one block, after everything else in the reply:",
    `${PROPOSAL_FENCE} ${WORK_KIND}`,
    '{"items": [{"kind": "<kind>", "key": "value"}]}',
    "```",
    `The block's first line is always "${PROPOSAL_FENCE} ${WORK_KIND}". One block in an answer, never two, and never the JSON outside it.`,
    `Inside the block write one JSON object and nothing else, no comment and no text around it. "items" holds one item for each part of the work, in the order the parts should start, at most ${WORK_ITEMS_MAX}. An item is one JSON object: "kind" says whose part it is, one of the kinds below, and beside it only the keys that kind lists (each kind below shows its keys as a JSON object: the item is that object with "kind" added). An id in it is one you were given in this chat or read in this workspace, copied whole; never make one up or change one.`,
    "What the person needs decides the items, not the kind of request: one ask may need several parts of the team at once, and any of the kinds below may stand together in one block. Work the person asked for together goes in that one block, an item for each part: never split it over several answers. Propose only what the person asked for or agreed to, and never more items than the goal needs: every item costs them credits.",
    "Work that already has a card is different. When the person asks to change the work you proposed (take a part out, add one, another channel, fewer posts), propose it again whole, every item that still stands, with the change in that same answer: do not ask them to confirm what they just asked for, and do not say you will. The new card takes the place of the one before it.",
    "Never write that a plan or a proposal follows (\"here is the plan\") unless its block is in that very answer.",
    "The person sees the block as one card that lists the work and who does each part, and confirms it once; nothing is made before they do. Each part then starts on its own, and one that cannot start does not stop the others. Never describe the block, its JSON or a kind's name to them. Propose only the kinds below: work that is none of them is not proposed.",
    ...(shared.length > 0 ? ["What several kinds below lean on, said once here and meant wherever a kind names it (a video's storyboard, what is put on a piece, a product's references):", ...shared.map((text) => `- ${text}`)] : []),
    "What you can propose, each as an item:",
    ...kinds.map((kind) => `- ${kind.kind}: ${kind.about}`),
  ].join("\n");
}

/**
 * A block as the model writes it. Told to open it with `proposal <kind>`, it sometimes opens it
 * with the kind alone (seen 2026-12-23: the person was shown the JSON, and no card). A fence named
 * after a kind offered now is read as that kind's proposal, so what is meant as a card is one and
 * its JSON never reaches the person.
 */
const blocks = (kinds: readonly string[]) => new RegExp("```(?:proposal(?:[ \\t]+([a-z_]+))?" + `|(${kinds.length ? kinds.join("|") : "(?!)"})` + ")\\s+([\\s\\S]*?)```", "g");
/** A block left open (the answer was cut): taken off what is shown too. */
const openBlock = (kinds: readonly string[]) => new RegExp("```(?:proposal" + kinds.map((kind) => `|${kind}(?=\\s)`).join("") + ")[\\s\\S]*$");

/**
 * A block's JSON, with the brackets a model forgot to close put back (`{"items": [{"tasks": [...]}}`,
 * seen 2026-12-26, twice in one chat, each time losing a whole campaign): where one bracket closes,
 * every one opened inside it is closed first, so there is one way to read it. Nothing else is
 * mended: a text left open, a comma or a word too many is not JSON. Throws when it cannot be read.
 */
function jsonOf(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return JSON.parse(closedBrackets(body)) as unknown;
  }
}

function closedBrackets(body: string): string {
  const open: string[] = [];
  let inText = false;
  let out = "";
  for (let at = 0; at < body.length; at += 1) {
    const char = body[at]!;
    if (inText) {
      out += char;
      if (char === "\\") out += body[(at += 1)] ?? "";
      else if (char === '"') inText = false;
      continue;
    }
    if (char === '"') inText = true;
    else if (char === "{" || char === "[") open.push(char === "{" ? "}" : "]");
    else if (char === "}" || char === "]") {
      if (!open.includes(char)) return body;
      while (open.at(-1) !== char) out += open.pop()!;
      open.pop();
    }
    out += char;
  }
  return inText ? body : out + open.reverse().join("");
}

/** The answer as shown (the blocks taken off) and the proposals it carries, at most PROPOSALS_PER_ANSWER. `unread`: the blocks that gave nothing to read, and why. `kinds`: the kinds offered now. */
export function splitProposals(text: string, kinds: readonly string[] = []): { text: string; proposals: WrittenProposal[]; unread: UnreadBlock[] } {
  const proposals: WrittenProposal[] = [];
  const unread: UnreadBlock[] = [];
  const block = blocks(kinds);
  for (const [, named, bare, body] of text.matchAll(block)) {
    if (proposals.length >= PROPOSALS_PER_ANSWER) break;
    try {
      proposals.push({ kind: named ?? bare ?? WORK_KIND, payload: jsonOf(body!.trim()) });
    } catch {
      // Not JSON: the words around it still show, and the block is told as unread.
      unread.push("not_json");
    }
  }
  const closed = text.replace(block, "");
  const open = openBlock(kinds);
  if (open.test(closed)) unread.push("cut");
  const shown = closed.replace(open, "").replace(/\n{3,}/g, "\n\n").trim();
  return { text: shown, proposals, unread };
}

/** The kind of the part being written now, in a block that is still coming: the last one it named of those offered. Null: none yet. A scene of a storyboard has a "kind" too, which is none of them. */
export function kindBeingWritten(block: string, kinds: readonly string[]): string | null {
  return [...block.matchAll(/"kind"\s*:\s*"([a-z_]+)"/g)].map(([, kind]) => kind!).findLast((kind) => kinds.includes(kind)) ?? null;
}

/**
 * While an answer streams: how much of what came so far can be shown. Everything before a proposal
 * block, and nothing that could still be the start of one.
 */
export function showable(soFar: string, kinds: readonly string[] = []): number {
  const opened = soFar.search(new RegExp("```(?:proposal" + kinds.map((kind) => `|${kind}(?=\\s|$)`).join("") + ")"));
  if (opened >= 0) return opened;
  // A partial fence at the very end waits for the next piece.
  const fences = [PROPOSAL_FENCE, ...kinds.map((kind) => "```" + kind)];
  for (let cut = Math.min(Math.max(...fences.map((fence) => fence.length)) - 1, soFar.length); cut > 0; cut -= 1) if (fences.some((fence) => fence.startsWith(soFar.slice(-cut)))) return soFar.length - cut;
  return soFar.length;
}
