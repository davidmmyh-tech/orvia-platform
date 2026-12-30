/**
 * The kinds a page of the store can be (sites/custom-pages.md, The kinds of page), in the order
 * they are offered. The list is the API's (page-kinds.ts), which checks it again; the names are in messages.ts. Pure.
 */
import type { components } from "@orvistra/api-client";

export type PageKind = components["schemas"]["PageKind"];

export const PAGE_KINDS = ["offer", "launch", "collection", "occasion", "story", "questions"] as const satisfies readonly PageKind[];
// Fails to compile when the API has a kind this list lacks.
const every: Exclude<PageKind, (typeof PAGE_KINDS)[number]> extends never ? true : false = true;
void every;

/** The kind a chat's card holds, or null when it holds none of ours. */
export const pageKindOf = (raw: unknown): PageKind | null => PAGE_KINDS.find((kind) => kind === raw) ?? null;
