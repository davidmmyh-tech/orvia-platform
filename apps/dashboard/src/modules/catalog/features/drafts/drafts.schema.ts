/**
 * The rules of asking the Store manager (commerce/store-manager.md). The bounds mirror the API's
 * `DRAFTS_PER_REQUEST`, `DRAFT_WORDS_MAX`, `DRAFT_NOTE_MAX`, `MAX_PICTURES` and
 * `DRAFT_PICTURES_READ`; the API checks again. Pure.
 */
import { z } from "zod";
import type { DraftAsk, DraftApproval, ProductProposal } from "../../shared/catalog.service";

export const DRAFTS_PER_REQUEST = 5;
export const WORDS_MAX = 2000;
export const NOTE_MAX = 1000;
export const MAX_PICTURES = 12;
export const PICTURES_READ = 4;

/** One product to prepare: the person's words and its pictures. A new product needs one of the two. */
export const entrySchema = (forProduct: boolean) =>
  z
    .object({ words: z.string().trim().max(WORDS_MAX, { error: "validation.tooLong" }), fileIds: z.array(z.string()).max(MAX_PICTURES) })
    .refine((values) => forProduct || values.words !== "" || values.fileIds.length > 0, { path: ["words"], error: "catalog.draft.ask.wordsRequired" });
export type EntryValues = z.infer<ReturnType<typeof entrySchema>>;
export const EMPTY_ENTRY: EntryValues = { words: "", fileIds: [] };

export const toAsk = (entries: readonly EntryValues[], productId?: string): DraftAsk[] =>
  entries.map((entry) => ({ productId, words: entry.words.trim(), fileIds: entry.fileIds.length > 0 ? entry.fileIds : undefined }));

const LABEL_MAX = 60;
/** A draft's or an entry's words as one short line; empty when there are none. */
export function wordsLine(words: string): string {
  const line = words.trim().split(/\r?\n/)[0] ?? "";
  return line.length > LABEL_MAX ? `${line.slice(0, LABEL_MAX).trimEnd()}…` : line;
}

export const noteSchema = z.object({ note: z.string().trim().max(NOTE_MAX, { error: "validation.tooLong" }) });
export type NoteValues = z.infer<typeof noteSchema>;

/** What the person chose to leave out of a draft, as the approval the API takes. */
export const toApproval = (proposal: ProductProposal, without: { category: boolean; specs: ReadonlySet<string> }): DraftApproval => ({
  withoutNewCategory: without.category && proposal.category?.name ? true : undefined,
  withoutNewSpecs: proposal.specs.flatMap((spec) => (spec.key !== null && without.specs.has(spec.key) ? [spec.key] : [])),
});
