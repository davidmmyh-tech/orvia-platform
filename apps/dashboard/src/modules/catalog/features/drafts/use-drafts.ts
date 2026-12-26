import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { waitingKey } from "@/lib/review/waiting-key";
import { catalogQuery, categoriesKey, categoriesQuery, draftQuery, draftsKey, draftsQuery, productChanged, productQuery, specsKey, specsQuery } from "../../shared/catalog-queries";
import { approveDraft, askDrafts, discardDraft, type DraftGroup, type ProductDraft, redoDraft } from "../../shared/catalog.service";
import { EMPTY_ENTRY, entrySchema, type EntryValues, noteSchema, type NoteValues, toApproval, toAsk } from "./drafts.schema";

/** The Store manager's drafts: what is read and what can be done with one. No markup. */

/** The drafts not decided yet; with a product, only that product's, and whether it can be prepared (not archived). */
export function useDrafts(workspaceId: string, productId?: string) {
  const catalog = useQuery(catalogQuery(workspaceId));
  const drafts = useQuery({ ...draftsQuery(workspaceId), enabled: catalog.isSuccess });
  const product = useQuery({ ...productQuery(workspaceId, productId ?? ""), enabled: productId !== undefined && catalog.isSuccess });
  const items = (drafts.data ?? []).filter((draft) => productId === undefined || draft.productId === productId);
  return { catalog, drafts, items, archived: product.data?.archived === true };
}

/**
 * One draft as a card of the chat shows it (ai-and-chat.md, Reviewing in the chat): from the list
 * the shell already reads again as drafts move (DraftToasts), so a card adds no reading of its
 * own; once decided it leaves that list and is read alone.
 */
export function useShownDraft(workspaceId: string, draftId: string) {
  const catalog = useQuery(catalogQuery(workspaceId));
  const list = useQuery({ ...draftsQuery(workspaceId), refetchInterval: false });
  const listed = list.data?.find((draft) => draft.id === draftId);
  const alone = useQuery({ ...draftQuery(workspaceId, draftId), enabled: !list.isPending && !listed });
  return {
    draft: listed ?? alone.data,
    catalog: catalog.data,
    error: catalog.error ?? (listed ? null : alone.error),
    retry: () => {
      if (catalog.isError) void catalog.refetch();
      if (alone.isError) void alone.refetch();
    },
  };
}

/** One entry of a request: the person's words and pictures. */
export function useEntryForm(forProduct: boolean, entry: EntryValues = EMPTY_ENTRY) {
  return useAppForm<EntryValues>({ resolver: zodResolver(entrySchema(forProduct)), defaultValues: entry });
}

/** Sends a request: each entry becomes a draft the Store manager starts on at once. */
export function useAskDrafts(workspaceId: string, productId: string | undefined, onAsked: () => void) {
  return useMutation({
    mutationFn: (entries: readonly EntryValues[]) => askDrafts(workspaceId, toAsk(entries, productId)),
    onSuccess: (asked) => {
      queryClient.setQueryData<ProductDraft[]>(draftsKey(workspaceId), (now) => [...asked, ...(now ?? []).filter((one) => !asked.some((draft) => draft.id === one.id))]);
      void queryClient.invalidateQueries({ queryKey: draftsKey(workspaceId) });
      onAsked();
    },
  });
}

const put = (workspaceId: string, draft: ProductDraft) => queryClient.setQueryData<ProductDraft[]>(draftsKey(workspaceId), (now) => (now ?? []).map((one) => (one.id === draft.id ? draft : one)));
/** A draft that was answered: it leaves the list, and no longer waits for the person. */
const drop = (workspaceId: string, draftId: string) => {
  queryClient.setQueryData<ProductDraft[]>(draftsKey(workspaceId), (now) => (now ?? []).filter((one) => one.id !== draftId));
  void queryClient.invalidateQueries({ queryKey: waitingKey(workspaceId) });
};
/** It could not be answered: it may have been answered elsewhere meanwhile, so the list is read again. */
const reread = (workspaceId: string) => void queryClient.invalidateQueries({ queryKey: draftsKey(workspaceId) });

/** Putting a draft away: nothing in the catalog changes. */
export function useDiscardDraft(workspaceId: string) {
  return useMutation({ mutationFn: (draftId: string) => discardDraft(workspaceId, draftId), onSuccess: (_, draftId) => drop(workspaceId, draftId) });
}

/** A draft under review: the names its ids stand for, and its three actions. */
export function useDraftReview(workspaceId: string, draft: ProductDraft, onApproved?: (productId: string, created: boolean) => void, onDiscarded?: () => void) {
  const categories = useQuery(categoriesQuery(workspaceId));
  const specs = useQuery(specsQuery(workspaceId));
  const note = useAppForm<NoteValues>({ resolver: zodResolver(noteSchema), defaultValues: { note: "" } });
  const redo = useMutation({
    mutationFn: (input: { group: DraftGroup; note: string }) => redoDraft(workspaceId, draft.id, input.group, input.note),
    onSuccess: (next) => {
      put(workspaceId, next);
      reread(workspaceId);
    },
  });
  const approve = useMutation({
    mutationFn: (without: { category: boolean; specs: ReadonlySet<string> }) => approveDraft(workspaceId, draft.id, draft.proposal ? toApproval(draft.proposal, without) : {}),
    onSuccess: (product) => {
      drop(workspaceId, draft.id);
      productChanged(workspaceId, product);
      void queryClient.invalidateQueries({ queryKey: specsKey(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: categoriesKey(workspaceId) });
      onApproved?.(product.id, draft.productId === null);
    },
    onError: () => reread(workspaceId),
  });
  const discard = useMutation({
    mutationFn: () => discardDraft(workspaceId, draft.id),
    onSuccess: () => {
      drop(workspaceId, draft.id);
      onDiscarded?.();
    },
    onError: () => reread(workspaceId),
  });
  return { categories: categories.data ?? [], specs: specs.data ?? [], note, redo, approve, discard, busy: redo.isPending || approve.isPending || discard.isPending };
}
