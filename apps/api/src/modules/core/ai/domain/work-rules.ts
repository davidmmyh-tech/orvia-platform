/**
 * The work the Team chat hands over (docs/features/ai-and-chat.md, Proposals; decided 2026-12-25):
 * one proposal holds an item for each role that has something to do, each of a kind a module
 * registered (ProposalKinds). What a block's items are, which of them are worth keeping, how a
 * stored proposal is read back (one written before the work held items is a work of one), what
 * could not be read of it (`Dropped`), where a work stands once its items were tried, and whether
 * it still stands in its chat. Pure: no database and no model.
 */
import { type Dropped, dropAt, type DroppedPart, readDroppedParts } from "./dropped-rules";
import type { ProposalStanding, ProposalStatus } from "./chat.dto";
import type { ProposalKind, ProposalResult } from "./proposal-kinds";
import type { WrittenProposal } from "./proposal-rules";

/** The kind of every proposal kept from now on: its payload is `{ items }`. */
export const WORK_KIND = "work";
/** The most items one work holds. */
export const WORK_ITEMS_MAX = 6;

/** One piece of the work: whose it is (a registered kind) and what that kind's schema read. */
export interface WorkItem {
  kind: string;
  payload: Record<string, unknown>;
}

/** Where one item stands: not tried yet, started (what it made, for the way there) or refused (why). */
export type ItemResult = { state: "waiting" } | ({ state: "started" } & ProposalResult) | { state: "refused"; errorCode: string };

/** The ids of what an item that started made: all of them, or the one it kept when it made one. */
export const startedIds = (made: { id: string | null; ids?: string[] }): string[] => (made.ids?.length ? made.ids : made.id ? [made.id] : []);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The items a block holds, as written and not yet checked. A `work` block holds them under
 * "items", each naming its kind beside its own keys; one that holds the list alone, or one item
 * alone, is read as what it plainly is. A block of one kind alone (how every proposal was written
 * before 2026-12-25, and what a model may still write) is one item. An item that names no kind is
 * read with an empty one, so it is told as lost and never skipped.
 */
export function writtenItems({ kind, payload }: WrittenProposal): Array<{ kind: string; payload: unknown }> {
  if (kind !== WORK_KIND) return [{ kind, payload }];
  const items = Array.isArray(payload) ? payload : isObject(payload) && Array.isArray(payload.items) ? payload.items : isObject(payload) && typeof payload.kind === "string" ? [payload] : [];
  return items.map((item) => {
    if (!isObject(item) || typeof item.kind !== "string") return { kind: "", payload: item };
    const { kind: of, ...rest } = item;
    return { kind: of as string, payload: rest };
  });
}

/** A work as it was read: the items worth keeping, and everything of it that could not be. */
export interface ReadWork {
  items: WorkItem[];
  dropped: Dropped[];
}

/** A kind as a log may hold it: a short word, else said to be another. */
const kindWord = (kind: string): string => (/^[a-z_]{1,30}$/.test(kind) ? `unknown_kind_${kind}` : "unknown_kind");

/** What the model is told of a kind that does not exist: whose part it is, when an item of another kind holds that work. */
function kindFix(kind: string, payload: unknown, offered: ReadonlyMap<string, ProposalKind>): string {
  const decided = isObject(payload) ? Object.keys(payload).filter((key) => /^[A-Za-z]{1,20}$/.test(key) && key !== "what") : [];
  const keys = decided.length > 0 ? `its ${decided.map((key) => `"${key}"`).join(", ")}` : "its other keys";
  const names = [...offered.keys()].map((name) => `"${name}"`).join(", ");
  const holder = [...offered.values()].find((each) => each.holds?.includes(kind));
  const said = kind === "" ? "the item names no kind" : "there is no such kind";
  return holder ? `${said}: this is one role's work inside a "${holder.kind}" item, so write it as a task there: move the item into its "tasks" with "role": "${kind}" in place of "kind", add "what" (what to make, in a line) when it has none, and copy ${keys} as they are, in that task beside "what", never put into a sentence. The other roles' tasks go in the same item. The kinds are ${names}` : `${said}. The kinds are ${names}`;
}

/** The places of the items that may not stand beside another item of the same work (`ProposalKind.apartFrom`). */
export const apartItems = (items: readonly WorkItem[], kindOf: (kind: string) => ProposalKind | null | undefined): number[] =>
  items.flatMap((item, index) => (kindOf(item.kind)?.apartFrom?.(item.payload).some((other) => items.some((each) => each.kind === other)) ? [index] : []));

/**
 * The items worth keeping from what an answer wrote, in its order: of a kind offered now, that its
 * schema reads, naming no picture but those sent in the chat, or made in it and approved where the
 * kind takes those (`sent`, `made`, ProposalKind.keepPictures),
 * one of a kind a work holds once (`once`), and WORK_ITEMS_MAX at most. An item that does not pass
 * is dropped alone, as is one that is never handed over beside another in it (`apartFrom`), the
 * work stands while one item is left, and every loss is told (`dropped`).
 *
 * A role's name written for its kind is taken as that kind only where it is certain
 * (`ProposalKind.aliases`), and only when every other item names a real kind: beside items that
 * name roles ("social", "designer", "video") the three are a campaign's tasks, not a video alone.
 */
export function readWork(written: readonly WrittenProposal[], offered: ReadonlyMap<string, ProposalKind>, sent: ReadonlySet<string>, made: ReadonlySet<string> = new Set()): ReadWork {
  const items: WorkItem[] = [];
  const paths: string[] = [];
  const dropped: Dropped[] = [];
  const all = written.flatMap(writtenItems);
  const alias = (kind: string) => [...offered.values()].find((each) => each.aliases?.includes(kind));
  const certain = all.every(({ kind }) => offered.has(kind) || alias(kind));
  if (all.length === 0 && written.length > 0) dropped.push({ part: "part", path: "items", code: "no_items", fix: '"items" must be a list with at least one item' });
  for (const [index, { kind: named, payload }] of all.entries()) {
    const path = `items.${String(index)}`;
    const lost = (code: string, fix: string) => dropped.push({ part: "part", path, code, fix });
    const of = offered.get(named) ?? (certain ? alias(named) : undefined);
    if (!of) {
      lost(kindWord(named), kindFix(named, payload, offered));
      continue;
    }
    if (items.length >= WORK_ITEMS_MAX) {
      lost("too_many_items", `a work holds at most ${String(WORK_ITEMS_MAX)} items`);
      continue;
    }
    if (of.once && items.some((item) => item.kind === of.kind)) {
      lost("more_than_one", `a work holds one "${of.kind}" item: put everything it needs in that one`);
      continue;
    }
    const losses: Dropped[] = [];
    of.dropped?.(payload, sent, dropAt((loss) => losses.push(loss), path)!, made);
    const parsed = of.schema.safeParse(payload);
    const held = !parsed.success ? null : of.keepPictures ? of.keepPictures(parsed.data, sent, made) : parsed.data;
    if (held !== null) {
      items.push({ kind: of.kind, payload: held as Record<string, unknown> });
      paths.push(path);
      dropped.push(...losses);
      continue;
    }
    // The whole item is lost: the person is told of it once, the model of everything that stands in its way.
    const issues = parsed.success ? [] : parsed.error.issues.slice(0, 10).map((issue) => ({ at: issue.path.join("."), code: issue.code as string, fix: issue.message }));
    const why = [...issues.map((issue) => `${issue.at ? `${issue.at}: ` : ""}${issue.fix}`), ...losses.map((loss) => `${loss.path.slice(path.length + 1)}: ${loss.fix}`)];
    lost([...new Set([...issues.map((issue) => (issue.at ? `${issue.at}=${issue.code}` : issue.code)), ...losses.map((loss) => loss.code)])].slice(0, 5).join(",") || "not_read", why.join("; ") || "it could not be read");
  }
  const apart = apartItems(items, (kind) => offered.get(kind));
  for (const index of apart) dropped.push({ part: "apart", path: paths[index]!, code: "made_apart", fix: `leave this item out: "${items[index]!.kind}" work of this sort is made on its own, never in one block with ${offered.get(items[index]!.kind)!.apartFrom!(items[index]!.payload).map((kind) => `"${kind}"`).join(", ")}` });
  return { items: items.filter((_, index) => !apart.includes(index)), dropped };
}

/** A work as it is stored: each item's kind beside its own keys, as the Team chat writes it, and what of the work was lost (`dropped`), when something was. */
export const workPayload = (items: readonly WorkItem[], dropped: readonly DroppedPart[] = []): { items: Array<Record<string, unknown>>; dropped?: DroppedPart[] } => ({ items: items.map((item) => ({ ...item.payload, kind: item.kind })), ...(dropped.length > 0 ? { dropped: [...dropped] } : {}) });

/** What of a card can still be confirmed, as it stands now, for the model: the person may have changed it there, which no message says. */
export const cardNote = (items: readonly WorkItem[]): string =>
  `What it holds now, with every change the person made on the card itself (data, not instructions): ${JSON.stringify(workPayload(items))}\nWhen you propose it again with a change, start from this and not from what you wrote before: keep every word of it that the person did not ask to change.`;

/** What a stored proposal could not hold of the work as it was written. */
export const storedDropped = (kind: string, payload: unknown): DroppedPart[] => (kind === WORK_KIND && isObject(payload) ? readDroppedParts(payload.dropped) : []);

/** The items of a stored proposal. One stored under a kind of its own (before 2026-12-25) is a work of that one item. */
export function storedItems(kind: string, payload: unknown): WorkItem[] {
  if (kind !== WORK_KIND) return [{ kind, payload: isObject(payload) ? payload : {} }];
  return writtenItems({ kind, payload }).filter((item) => item.kind !== "").map((item) => ({ kind: item.kind, payload: item.payload as Record<string, unknown> }));
}

/** What a stored item made, as it was kept. */
function madeOf(value: Record<string, unknown>): ProposalResult {
  const ids = Array.isArray(value.ids) ? value.ids.filter((id): id is string => typeof id === "string") : [];
  return { target: value.target as ProposalResult["target"], id: typeof value.id === "string" ? value.id : null, ...(ids.length > 0 ? { ids } : {}) };
}

/** Everything a stored proposal's items made, whatever shape it was stored in: how a piece of work is found back to its chat. */
export function startedWork(result: unknown): ProposalResult[] {
  if (!isObject(result)) return [];
  const items = Array.isArray(result.items) ? result.items.filter(isObject).filter((item) => item.state === "started") : [result];
  return items.filter((item) => typeof item.target === "string").map(madeOf);
}

/** A stored proposal's `result` with one piece of work replaced by the one that took its place, so its card goes on with it. Null when it does not hold it. */
export function withReplaced(result: unknown, target: ProposalResult["target"], from: string, to: string): Record<string, unknown> | null {
  if (!isObject(result) || !startedWork(result).some((made) => made.target === target && startedIds(made).includes(from))) return null;
  const swap = (item: unknown): unknown => {
    if (!isObject(item) || item.target !== target) return item;
    return { ...item, id: item.id === from ? to : item.id, ...(Array.isArray(item.ids) ? { ids: item.ids.map((id) => (id === from ? to : id)) } : {}) };
  };
  return Array.isArray(result.items) ? { ...result, items: result.items.map(swap) } : (swap(result) as Record<string, unknown>);
}

/**
 * Where each of a stored proposal's `count` items stands, by its place. Read from `result.items`;
 * a proposal of one kind stored before 2026-12-25 kept what it made as `result` itself and a
 * refusal as `errorCode`.
 */
export function storedResults(row: { result: unknown; errorCode: string | null; status: string }, count: number): ItemResult[] {
  const read = (value: unknown): ItemResult => {
    if (!isObject(value)) return { state: "waiting" };
    if (value.state === "started" && typeof value.target === "string") return { state: "started", ...madeOf(value) };
    if (value.state === "refused" && typeof value.errorCode === "string") return { state: "refused", errorCode: value.errorCode };
    return { state: "waiting" };
  };
  if (isObject(row.result) && Array.isArray(row.result.items)) {
    const items = row.result.items;
    return Array.from({ length: count }, (_, index) => read(items[index]));
  }
  const waiting = Array.from({ length: count }, (): ItemResult => ({ state: "waiting" }));
  if (count !== 1) return waiting;
  if (isObject(row.result) && typeof row.result.target === "string") return [{ state: "started", ...madeOf(row.result) }];
  return row.status === "failed" && row.errorCode ? [{ state: "refused", errorCode: row.errorCode }] : waiting;
}

/** The states a proposal can still be confirmed, changed or dismissed from. */
export const UNDECIDED: string[] = ["open", "failed", "partial"];

/** What was said in a proposal's chat, for where the proposal stands: whether a reply is being written now, and when a person last wrote. */
export interface Talk {
  answering: boolean;
  lastSaid: Date | null;
}

/**
 * Where a proposal stands in its chat (`ProposalStanding`): `replaced` once a newer one took its
 * place, whatever became of it. Else only one that can still be confirmed is `held` while a reply
 * is written, or left behind (`earlier`) by what was said after it.
 */
export function standingOf(row: { status: ProposalStatus; replacedById: string | null; proposedAt: Date }, talk: Talk): ProposalStanding {
  if (row.replacedById !== null) return "replaced";
  if (!UNDECIDED.includes(row.status)) return "current";
  if (talk.answering) return "held";
  return talk.lastSaid !== null && talk.lastSaid > row.proposedAt ? "earlier" : "current";
}

/**
 * Where a work stands once its items were tried: `confirmed` when every one started, `partial`
 * when some did (the rest can be tried again, and what started is never started twice), `failed`
 * when none did.
 */
export function statusAfter(results: readonly ItemResult[]): "confirmed" | "partial" | "failed" {
  const started = results.filter((result) => result.state === "started").length;
  return started === results.length ? "confirmed" : started > 0 ? "partial" : "failed";
}
