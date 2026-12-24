/**
 * How the Team lead proposes work (docs/features/ai-and-chat.md, Proposals): the model ends an
 * answer with one fenced block per proposal; our code takes the blocks off what is shown, checks
 * each with the schema of its kind, and keeps it as a card the person confirms. Nothing is made
 * before they do. Pure: no database and no model.
 */

/** A proposal block opens with this, then the kind, then JSON, and closes with three backticks. */
export const PROPOSAL_FENCE = "```proposal";
/** The most proposals one answer may carry. */
export const PROPOSALS_PER_ANSWER = 3;

export interface ProposalKindInfo {
  kind: string;
  /** For the model: what confirming does, and the JSON it writes. */
  about: string;
}

export interface WrittenProposal {
  kind: string;
  /** The JSON as written, parsed. Checked by the kind's schema afterwards. */
  payload: unknown;
}

/** What the model is told about proposing: the kinds it may propose, and the one way to write them. */
export function proposalNote(kinds: readonly ProposalKindInfo[]): string {
  if (kinds.length === 0) return "";
  return [
    "When the person asks for work your team makes, or agrees to your suggestion, propose it: answer in a sentence or two, then end the answer with one block per piece of work, at most three, after everything else in the reply:",
    `${PROPOSAL_FENCE} <kind>`,
    '{"key": "value"}',
    "```",
    `The block's first line is always the word "proposal", a space, then the kind: for example "${PROPOSAL_FENCE} ${kinds[0]!.kind}". Never the kind alone, and never the JSON outside a block.`,
    "Inside a block write one JSON object and nothing else: only the keys its kind lists below, no comment and no text around it. An id in it is one you were given in this chat or read in this workspace, copied whole; never make one up or change one.",
    "When the person asks to change something you proposed (take a task out, add one, another channel, fewer posts), propose it again whole with the change in that same answer: do not ask them to confirm what they just asked for, and do not say you will. The new card takes the place of the one before it.",
    "Never write that a plan or a proposal follows (\"here is the plan\") unless its block is in that very answer.",
    "The person sees each block as a card and confirms it; nothing is made before they do. Never describe a block, its JSON or its kind's name to them. Propose only the kinds below: work that is none of them is not proposed.",
    "What you can propose:",
    ...kinds.map((kind) => `- ${kind.kind}: ${kind.about}`),
  ].join("\n");
}

/**
 * A block as the model writes it. Told to open it with `proposal <kind>`, it sometimes opens it
 * with the kind alone (seen 2026-12-23: the person was shown the JSON, and no card). A fence named
 * after a kind offered now is read as that kind's proposal, so what is meant as a card is one and
 * its JSON never reaches the person.
 */
const blocks = (kinds: readonly string[]) => new RegExp("```(?:proposal[ \\t]+([a-z_]+)" + `|(${kinds.length ? kinds.join("|") : "(?!)"})` + ")\\s+([\\s\\S]*?)```", "g");
/** A block left open (the answer was cut): taken off what is shown too. */
const openBlock = (kinds: readonly string[]) => new RegExp("```(?:proposal" + kinds.map((kind) => `|${kind}(?=\\s)`).join("") + ")[\\s\\S]*$");

/** The answer as shown (the blocks taken off) and the proposals it carries, at most PROPOSALS_PER_ANSWER. A block that is not JSON is dropped. `kinds`: the kinds offered now. */
export function splitProposals(text: string, kinds: readonly string[] = []): { text: string; proposals: WrittenProposal[] } {
  const proposals: WrittenProposal[] = [];
  const block = blocks(kinds);
  for (const [, named, bare, body] of text.matchAll(block)) {
    if (proposals.length >= PROPOSALS_PER_ANSWER) break;
    try {
      proposals.push({ kind: (named ?? bare)!, payload: JSON.parse(body!.trim()) });
    } catch {
      // Not JSON: no card. The words around it still show.
    }
  }
  const shown = text.replace(block, "").replace(openBlock(kinds), "").replace(/\n{3,}/g, "\n\n").trim();
  return { text: shown, proposals };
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
