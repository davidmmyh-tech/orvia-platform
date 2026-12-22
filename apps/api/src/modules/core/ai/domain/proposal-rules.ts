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
    "When the person asks for work your team makes, or agrees to your suggestion, propose it: answer in a sentence or two, then end the answer with one block per piece of work, at most three:",
    `${PROPOSAL_FENCE} <kind>`,
    '{"key": "value"}',
    "```",
    "The person sees each block as a card and confirms it; nothing is made before they do. Write only the kinds below, with only real ids you read in this workspace. Never say the work is made, sent or scheduled.",
    "What you can propose:",
    ...kinds.map((kind) => `- ${kind.kind}: ${kind.about}`),
  ].join("\n");
}

const BLOCK = /```proposal[ \t]+([a-z_]+)\s+([\s\S]*?)```/g;

/** The answer as shown (the blocks taken off) and the proposals it carries, at most PROPOSALS_PER_ANSWER. A block that is not JSON is dropped. */
export function splitProposals(text: string): { text: string; proposals: WrittenProposal[] } {
  const proposals: WrittenProposal[] = [];
  for (const [, kind, body] of text.matchAll(BLOCK)) {
    if (proposals.length >= PROPOSALS_PER_ANSWER) break;
    try {
      proposals.push({ kind: kind!, payload: JSON.parse(body!.trim()) });
    } catch {
      // Not JSON: no card. The words around it still show.
    }
  }
  // A block left open (the answer was cut) is taken off too.
  const shown = text.replace(BLOCK, "").replace(/```proposal[\s\S]*$/, "").trim();
  return { text: shown, proposals };
}

/**
 * While an answer streams: how much of what came so far can be shown. Everything before a proposal
 * block, and nothing that could still be the start of one.
 */
export function showable(soFar: string): number {
  const at = soFar.indexOf(PROPOSAL_FENCE);
  if (at >= 0) return at;
  // A partial fence at the very end waits for the next piece.
  for (let cut = Math.min(PROPOSAL_FENCE.length - 1, soFar.length); cut > 0; cut -= 1) if (PROPOSAL_FENCE.startsWith(soFar.slice(-cut))) return soFar.length - cut;
  return soFar.length;
}
