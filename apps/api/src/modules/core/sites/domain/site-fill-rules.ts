/**
 * The rules of the fill action (docs/features/sites/fill.md): what the Web designer is asked,
 * how much may be written, and how a run ends. Pure: no database, no clock. What the Designer is
 * asked for the site's pictures is in drawn-picture-rules.ts.
 * Which settings may be written, where a picture may be made and how an answer becomes changes
 * is the templates' own (`fillTargets`, `pictureSlots`, `readFill`); who the two roles are is
 * the team's (`ROLES`).
 */
import type { FillTarget, FillText, Language } from "@orvistra/templates";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { type RoleId, ROLES } from "@/modules/core/team/team.module";

/** The role of the team that drafts the site; the Designer makes its pictures (drawn-pictures.ts). */
export const SITE_WRITER: RoleId = "web";
/** The draft's name in the ledger and the AI call records. */
export const SITE_FILL_ACTION = "site.fill";
export const FILL_SITE_QUEUE = "sites.fill-site";
export interface FillSiteJob {
  fillId: string;
  requestId?: string;
}

/** The longest note a person writes with what they ask for. */
export const FILL_NOTE_MAX = 1000;
/** A run waiting or working longer than this is lost (its worker died): it counts as failed, and another may start. */
export const FILL_STUCK_MINUTES = 10;

export const FILL_STATUSES = ["queued", "working", "done", "failed"] as const;
export type FillStatus = (typeof FILL_STATUSES)[number];
export const FILL_RUNNING: readonly FillStatus[] = ["queued", "working"];

/**
 * Why a run failed, as a key the dashboard turns into text. The first four are refusals met when
 * the model is asked (the same keys every AI action answers); `site_out_of_date`: the store's
 * template changed between the asking and the run; `nothing_usable`: the answer held no text
 * that fits; `failed`: anything else.
 */
export const FILL_ERRORS = ["credits_exhausted", "plan_required", "ai_unavailable", "brief_incomplete", "workspace_locked", "site_out_of_date", "nothing_usable", "failed"] as const;
export type FillError = (typeof FILL_ERRORS)[number];
export const fillErrorOf = (code: string | null | undefined): FillError => ((FILL_ERRORS as readonly string[]).includes(code ?? "") ? (code as FillError) : "failed");
/** What became of a run's work on a public store: it waits (`open`) until the person approves or discards it. */
export const PROPOSAL_STATES = ["open", "applied", "discarded"] as const;
export type ProposalState = (typeof PROPOSAL_STATES)[number];
export const proposalStateOf = (value: string | null): ProposalState | null => ((PROPOSAL_STATES as readonly string[]).includes(value ?? "") ? (value as ProposalState) : null);

const LANGUAGE_NAMES: Record<Language, string> = { en: "English", ar: "Arabic" };

/** How the Web designer answers a draft of the site: said after who it is, before the brief. */
const SITE_SHAPE = [
  "Answer with one JSON object and nothing else. Its keys are the names of the settings you are asked for; leave out any you cannot decide from the brief.",
  "Use only what the brief says. Never invent a price, an offer, a guarantee, a delivery or reply time, a number, a customer, an award or any other fact. Never leave a placeholder in a store's text: leave the text out instead. Write in the brief's voice, and never say that a text was written by a machine.",
  "Texts are plain: no HTML, no Markdown, no emoji unless the brief's voice asks for them. Keep within each text's length.",
  "Show a section only when the brief gives enough to fill it well, and lay each one out for the pictures it has or will have.",
].join("\n");

/** The system turn: the Web designer, how it answers, and the brief. The same for every run of a workspace until its brief changes, so the provider's cache can hit. */
export const fillSystemTurn = (brief: string): TextTurn => ({ role: "system", content: `${ROLES[SITE_WRITER].instructions}\n\n${SITE_SHAPE}\n\n${brief}` });

const lengthOf = (text: Pick<FillText, "max">): string => (text.max === null ? "" : ` of at most ${String(text.max)} characters`);
export const noteOf = ({ note }: Pick<FillText, "note">): string => [note.purpose, note.style].filter(Boolean).join(" ");

/** One target as the model reads it: its name, its shape and bound, and the template's note for it. */
function describe(target: FillTarget): string {
  if (target.kind === "toggle") return `"${target.path}": true or false. ${noteOf(target)}`;
  if (target.kind === "color") return `"${target.path}": a colour as "#RRGGBB", or null. ${noteOf(target)}`;
  if (target.kind === "font") return `"${target.path}": one of ${target.options.map((option) => `"${option}"`).join(", ")}, or null. ${noteOf(target)}`;
  if (target.kind === "choice") return `"${target.path}": one of ${target.options.map((option) => `"${option}"`).join(", ")}. ${noteOf(target)}`;
  if (target.kind !== "list") return `"${target.path}": a text${lengthOf(target)}. ${noteOf(target)}`;
  const parts = target.items.map((part) => `"${part.key}": a text${lengthOf(part)} (${noteOf(part)})`).join(", ");
  return `"${target.path}": a list${target.max === null ? "" : ` of at most ${String(target.max)} items`}, each an object with ${parts}. ${noteOf(target)}`;
}

/**
 * What is asked: the person's own note first, the languages, each setting with its note, where a
 * picture is or will be, and for one group what it says now, so "shorter" or "warmer" has
 * something to work on.
 */
export function fillRequest(input: {
  targets: readonly FillTarget[];
  languages: readonly Language[];
  note: string | null;
  now: Readonly<Record<string, unknown>> | null;
  /** Each picture setting the targets sit beside, and whether it has a picture, will have one (the Designer is making it) or has none. */
  pictures?: ReadonlyArray<{ path: string; state: "there" | "coming" | "none" }>;
  /** The template the site is drawn with, as it describes itself to the Web designer (`forDesigner`). */
  template?: string;
  /** That template's look and feel, in its own words (`look`): what the texts and the choices of look are written for. */
  look?: string;
  /** What the store has with that template (`describeUses`): facts, so no text points at a page it does not have. */
  has?: string;
  /** After a change of template: the texts the store had in the one it used before, by setting. */
  before?: { template: string; texts: Readonly<Record<string, unknown>> } | null;
  /** Changes asked for on a proposal: what the settings say now (`now`) is what it proposed. */
  redo?: boolean;
  /** A draft made anew: what the settings say now (`now`) is what the person did not want kept. */
  fresh?: boolean;
}): TextTurn {
  const parts: string[] = [];
  if (input.template) parts.push(`[The template]\n${input.template}`);
  if (input.look) parts.push(`[The template's look]\n${input.look}`);
  if (input.has) parts.push(`[What the store has]\n${input.has}`);
  if (input.note) parts.push(`[What the person asked for]\n${input.note}`);
  const example = `{ ${input.languages.map((language) => `"${language}": "…"`).join(", ")} }`;
  parts.push(`[Languages]\nWrite every text in ${input.languages.map((language) => `${LANGUAGE_NAMES[language]} ("${language}")`).join(" and ")}. A text is an object with one entry per language: ${example}.`);
  parts.push(`[Settings to write]\n${input.targets.map(describe).join("\n")}`);
  if (input.before)
    parts.push(
      `[What the store said in its previous template, ${input.before.template}]\nThe store just changed template. These are its own texts there. Reuse their words and facts wherever a setting here has the same purpose, shortened or reshaped to fit; write from the brief only what they do not cover.\n${Object.entries(input.before.texts).map(([path, value]) => `"${path}": ${JSON.stringify(value)}`).join("\n")}`,
    );
  if (input.pictures?.length) parts.push(`[Pictures]\n${input.pictures.map((picture) => `"${picture.path}": ${PICTURE_STATES[picture.state]}`).join("\n")}`);
  if (input.now && input.redo) parts.push("[This is your last draft again]\nThe person read it and asked for the change above. Write what that change needs, and leave out every setting it does not touch: it stays as it says now.");
  if (input.now && input.fresh) parts.push("[A new draft]\nThe person wants another draft, not the one below. Write every setting again with another angle, other words and, where a choice is left to you, another choice. Keep only the facts.");
  if (input.now) parts.push(`[What they say now]\n${Object.entries(input.now).map(([path, value]) => `"${path}": ${JSON.stringify(value)}`).join("\n")}`);
  return { role: "user", content: parts.join("\n\n") };
}

/** What the Team chat is told of the store's one draft that nobody answered yet: what is asked for next takes its place. */
export const siteStandingNote = (state: "waiting" | "making"): string =>
  `[The draft of the store's site]\n${
    state === "making"
      ? "The Web designer is drafting the store's site now. Another site_fill cannot start before that draft is ready: say so, and propose it then."
      : 'The Web designer\'s draft of the store\'s site waits for the person to approve it; until then the store shows what it did. When they want it different, propose site_fill again: "note" says only what to change, since everything else of that draft stays, and "pictures" is true only when they want new ones. Once they confirm, the new draft takes the place of the one there is, which can then no longer be approved.'
  }`;

const PICTURE_STATES = { there: "has a picture.", coming: "the Designer is making one now.", none: "has no picture." } as const;

export const FILL_MIN_TOKENS = 400;
export const FILL_MAX_TOKENS = 8000;
/** Texts whose field names no bound. */
const UNBOUNDED_CHARS: Record<FillText["kind"], number> = { text: 200, longText: 1500 };
const isChoice = (target: FillTarget): boolean => target.kind === "toggle" || target.kind === "choice" || target.kind === "color" || target.kind === "font";
/** Arabic takes about a token for every two characters; the keys and quotes around each text a few more. */
const CHARS_PER_TOKEN = 2;
const TOKENS_AROUND_A_TEXT = 20;

/** The most the model may write for these targets: what the credits held for the run cover. */
export function fillMaxTokens(targets: readonly FillTarget[], languages: readonly Language[]): number {
  const text = (part: FillText): number => TOKENS_AROUND_A_TEXT + (languages.length * (part.max ?? UNBOUNDED_CHARS[part.kind])) / CHARS_PER_TOKEN;
  const all = targets.reduce(
    (sum, target) => sum + (target.kind === "list" ? (target.max ?? 6) * target.items.reduce((items, part) => items + text(part), 0) : isChoice(target) ? TOKENS_AROUND_A_TEXT : text({ max: target.max, note: target.note, kind: target.kind === "longText" ? "longText" : "text" })),
    0,
  );
  return Math.min(FILL_MAX_TOKENS, Math.max(FILL_MIN_TOKENS, Math.ceil(all)));
}

/** Whether a run still counts as running at `now`. */
export const isLost = (status: string, createdAt: Date, now: Date): boolean => (FILL_RUNNING as readonly string[]).includes(status) && now.getTime() - createdAt.getTime() > FILL_STUCK_MINUTES * 60_000;
