import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { waitingKey } from "@/lib/review/waiting-key";
import { isPageRunGoing, pageQuery, pageRunQuery } from "../../shared/pages-queries";
import { askForPage } from "../../shared/pages.service";
import { previewLinkQuery } from "../../shared/site-queries";

/**
 * A page the Web designer writes, as a card in the chat (ai-and-chat.md, Reviewing in the chat;
 * sites/custom-pages.md): the page, its last run followed while it goes, and asking for changes,
 * which is another run on the same page. The page is read again when a run ends. Publishing is not
 * here: it is confirmed on the page's own editor. No markup.
 */
export function usePageReview(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  // Unlike in the editor, nothing is being typed here: the page is read again each time it is looked at.
  const page = useQuery({ ...pageQuery(workspaceId, pageId), staleTime: 0 });
  const run = useQuery(pageRunQuery(workspaceId, pageId));
  const link = useQuery(previewLinkQuery(workspaceId));
  const going = isPageRunGoing(run.data);
  const was = useRef(going);
  const { refetch } = page;
  useEffect(() => {
    if (was.current && !going) {
      void refetch();
      void queryClient.invalidateQueries({ queryKey: waitingKey(workspaceId) });
    }
    was.current = going;
  }, [going, refetch, queryClient, workspaceId]);
  const change = useMutation({
    mutationFn: (input: { note: string; pictures: boolean }) => askForPage(workspaceId, pageId, input),
    onSuccess: (started) => queryClient.setQueryData(pageRunQuery(workspaceId, pageId).queryKey, started),
    // Another person's run may be going: the card follows that one.
    onError: () => void run.refetch(),
  });
  return { page, run, link, going, change };
}
