/**
 * The rules of the fill action (docs/features/sites/fill.md): what the Web designer and the
 * Designer are asked, how much may be written, and how a run ends. Pure: no database, no clock.
 * Which settings may be written, where a picture may be made and how an answer becomes changes
 * is the templates' own (`fillTargets`, `pictureSlots`, `readFill`); who the two roles are is
 * the team's (`ROLES`).
 */
import type { FillTarget, FillText, Language, PictureSlot } from "@orvistra/templates";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { type RoleId, ROLES, taskSystemTurn } from "@/modules/core/team/team.module";

/** The roles of the team that do the action: one drafts the site, the other makes its pictures. */
export const SITE_WRITER: RoleId = "web";
export const SITE_ARTIST: RoleId = "designer";
/** The actions' names in the ledger and the AI call records: the Web designer's draft, the Designer writing what each picture shows, and each picture drawn. */
export const SITE_FILL_ACTION = "site.fill";
export const SITE_PICTURES_ACTION = "site.pictures";
export const SITE_PICTURE_ACTION = "site.picture";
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
/** Why fewer pictures were made than asked for: the same keys, and the switch for pictures (`ai_media`). */
export const PICTURE_ERRORS = [...FILL_ERRORS, "ai_media_closed"] as const;
export type PictureError = (typeof PICTURE_ERRORS)[number];
export const pictureErrorOf = (code: string | null | undefined): PictureError => ((PICTURE_ERRORS as readonly string[]).includes(code ?? "") ? (code as PictureError) : "failed");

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
const noteOf = ({ note }: Pick<FillText, "note">): string => [note.purpose, note.style].filter(Boolean).join(" ");

/** One target as the model reads it: its name, its shape and bound, and the template's note for it. */
function describe(target: FillTarget): string {
  if (target.kind === "toggle") return `"${target.path}": true or false. ${noteOf(target)}`;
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
}): TextTurn {
  const parts: string[] = [];
  if (input.note) parts.push(`[What the person asked for]\n${input.note}`);
  const example = `{ ${input.languages.map((language) => `"${language}": "…"`).join(", ")} }`;
  parts.push(`[Languages]\nWrite every text in ${input.languages.map((language) => `${LANGUAGE_NAMES[language]} ("${language}")`).join(" and ")}. A text is an object with one entry per language: ${example}.`);
  parts.push(`[Settings to write]\n${input.targets.map(describe).join("\n")}`);
  if (input.pictures?.length) parts.push(`[Pictures]\n${input.pictures.map((picture) => `"${picture.path}": ${PICTURE_STATES[picture.state]}`).join("\n")}`);
  if (input.now) parts.push(`[What they say now]\n${Object.entries(input.now).map(([path, value]) => `"${path}": ${JSON.stringify(value)}`).join("\n")}`);
  return { role: "user", content: parts.join("\n\n") };
}

const PICTURE_STATES = { there: "has a picture.", coming: "the Designer is making one now.", none: "has no picture." } as const;

/** The longest side of a picture made for a site, in pixels, and the step a side is rounded to. */
const PICTURE_SIDE = 1024;
const PICTURE_STEP = 64;
/** The size a place's picture is made in: its template's shape, the longest side fixed. */
export function pictureSize([width, height]: readonly [number, number]): { width: number; height: number } {
  const short = (ratio: number) => Math.max(PICTURE_STEP, Math.round((PICTURE_SIDE * ratio) / PICTURE_STEP) * PICTURE_STEP);
  return width >= height ? { width: PICTURE_SIDE, height: short(height / width) } : { width: short(width / height), height: PICTURE_SIDE };
}
/** The size tried again when the image model refuses a shape. */
export const PICTURE_SQUARE = { width: PICTURE_SIDE, height: PICTURE_SIDE } as const;

/** The system turn of the Designer's part: the Designer as every task has it, and the brief. */
export const picturesSystemTurn = (brief: string): TextTurn => taskSystemTurn(SITE_ARTIST, brief);

/**
 * What the Designer is asked: one picture for each place, numbered. The places are listed in the
 * shape the Designer answers in (its one brief for pictures, PICTURE_NOTE), a place's number where
 * a post's goes, so its answer is read by the rule that reads every set of pictures.
 */
export function picturesRequest(input: { slots: readonly PictureSlot[]; note: string | null }): TextTurn {
  const parts: string[] = [];
  if (input.note) parts.push(`[What the person asked for]\n${input.note}`);
  parts.push(
    "[Task]\nPictures for the pages of the business's online store. Each numbered place below needs one picture: write one picture for each, with the place's number where a post's number goes, and the format given. No words on any picture: the page writes its own text beside it.",
  );
  parts.push(`[Places]\n${input.slots.map((slot, index) => `### Picture: posts ${String(index + 1)} | wide\n${noteOf(slot)}`).join("\n\n")}`);
  return { role: "user", content: parts.join("\n\n") };
}

export const FILL_MIN_TOKENS = 400;
export const FILL_MAX_TOKENS = 8000;
/** Texts whose field names no bound. */
const UNBOUNDED_CHARS: Record<FillText["kind"], number> = { text: 200, longText: 1500 };
const isChoice = (target: FillTarget): boolean => target.kind === "toggle" || target.kind === "choice";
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
