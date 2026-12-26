import { EDITOR_SOURCE, withValue } from "@orvistra/templates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { waitingKey } from "@/lib/review/waiting-key";
import { isFillRunning, previewLinkQuery, siteFillByIdQuery, siteFillKey, siteKey, siteQuery, storeKey } from "../../shared/site-queries";
import { approveSiteProposal, changeSiteProposal, discardSiteProposal, type SiteFill, type StoreSite } from "../../shared/site.service";
import { usePreviewFrame } from "../../shared/use-preview-frame";

/** A run of the fill action as a card in the chat (ai-and-chat.md, Reviewing in the chat; sites/fill.md). No markup. */

/**
 * One run, followed while it goes, and its answers: the same three the editor and the API know.
 * Asking for changes starts another run in this one's place: the card goes on with it, and
 * `onReplaced` is told, for what names the run elsewhere (the chat's proposal, in the API already).
 */
export function useFillReview(workspaceId: string, fillId: string, onReplaced?: () => void) {
  const queryClient = useQueryClient();
  const [next, setNext] = useState<{ of: string; id: string } | null>(null);
  const id = next?.of === fillId ? next.id : fillId;
  const fill = useQuery(siteFillByIdQuery(workspaceId, id));
  // A run that ends may leave a proposal waiting: what waits for the person is counted again.
  const going = isFillRunning(fill.data);
  const was = useRef(going);
  useEffect(() => {
    if (was.current && !going) void queryClient.invalidateQueries({ queryKey: waitingKey(workspaceId) });
    was.current = going;
  }, [going, queryClient, workspaceId]);
  const answered = (run: SiteFill) => {
    queryClient.setQueryData(siteFillByIdQuery(workspaceId, run.id).queryKey, run);
    // The editor and the Dashboard read the store's last run: it is this one.
    queryClient.setQueryData(siteFillKey(workspaceId), run);
    void queryClient.invalidateQueries({ queryKey: waitingKey(workspaceId) });
  };
  // It may have been answered elsewhere meanwhile: the card reads how it stands.
  const reread = () => void queryClient.invalidateQueries({ queryKey: siteFillKey(workspaceId) });
  const approve = useMutation({
    mutationFn: () => approveSiteProposal(workspaceId, id),
    onSuccess: (run) => {
      answered(run);
      void queryClient.invalidateQueries({ queryKey: siteKey(workspaceId), exact: true });
      void queryClient.invalidateQueries({ queryKey: storeKey(workspaceId), exact: true });
    },
    onError: reread,
  });
  const discard = useMutation({ mutationFn: () => discardSiteProposal(workspaceId, id), onSuccess: answered, onError: reread });
  const change = useMutation({
    mutationFn: (input: { note: string; pictures: boolean }) => changeSiteProposal(workspaceId, id, input),
    onSuccess: (run) => {
      answered(run);
      setNext({ of: fillId, id: run.id });
      onReplaced?.();
    },
    onError: reread,
  });
  return { fill, approve, discard, change, busy: approve.isPending || discard.isPending || change.isPending };
}
export type FillReview = ReturnType<typeof useFillReview>;

/** The store as an open proposal would make it: its site and the preview's link. */
export function useProposedStore(workspaceId: string) {
  return { site: useQuery(siteQuery(workspaceId)), link: useQuery(previewLinkQuery(workspaceId)) };
}

/** The preview sent the store's settings with the proposal laid over them, each time a page of it loads. Nothing is saved by looking. */
export function useProposedPreview(site: StoreSite, proposed: Readonly<Record<string, unknown>>, previewUrl: string | undefined) {
  const [loads, setLoads] = useState(0);
  const { setFrame, send } = usePreviewFrame(
    previewUrl,
    useCallback(() => setLoads((count) => count + 1), []),
  );
  useEffect(() => {
    if (loads === 0) return;
    let settings = site.settings;
    for (const [path, value] of Object.entries(proposed)) settings = withValue(settings, path, value);
    send({ source: EDITOR_SOURCE, type: "settings", template: site.template, version: site.version, settings, pictures: site.pictures, models: site.models, videos: site.videos });
  }, [loads, site, proposed, send]);
  return setFrame;
}
