import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWorkEnded } from "@/lib/flow/work-ended";
import { isPageRunGoing, pageQuery, pageRunQuery } from "../../shared/pages-queries";
import { askForPage, undoPageRun } from "../../shared/pages.service";
import { type AskDesignerValues, askDesignerSchema } from "./ask-designer.schema";

/** The Web designer's runs on a page (sites/custom-pages.md): asking for one, watching it, telling how it ended, and putting the old page back. No markup. */

/**
 * The page's last run as this editor sees it. A run is the worker's, so it is asked about while it
 * goes; one that wrote makes the editor read the page again. One that ended before the editor was
 * opened is told of only while the page it replaced can still be put back.
 */
export function usePageRun(workspaceId: string, pageId: string) {
  const queryClient = useQueryClient();
  const query = useQuery(pageRunQuery(workspaceId, pageId));
  const latest = query.data ?? null;
  const going = isPageRunGoing(latest);
  useWorkEnded(workspaceId, going);
  const [watched, setWatched] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  /** The run whose page this editor has read. */
  const [read, setRead] = useState<string | null>(null);
  if (going && latest && watched !== latest.id) setWatched(latest.id);
  const ended =
    latest && !going && dismissed !== latest.id && (watched === latest.id || latest.canUndo)
      ? latest
      : null;
  const wrote = ended?.status === "done" && watched === ended.id ? ended.id : null;
  const readPage = () =>
    queryClient.invalidateQueries({
      queryKey: pageQuery(workspaceId, pageId).queryKey,
      exact: true,
    });
  const readRun = () =>
    queryClient.invalidateQueries({
      queryKey: pageRunQuery(workspaceId, pageId).queryKey,
      exact: true,
    });

  useEffect(() => {
    if (wrote)
      void queryClient
        .invalidateQueries({ queryKey: pageQuery(workspaceId, pageId).queryKey, exact: true })
        .then(() => setRead(wrote));
  }, [wrote, queryClient, workspaceId, pageId]);

  const ask = useMutation({
    mutationFn: ({ note, kind, pictures }: AskDesignerValues) =>
      askForPage(workspaceId, pageId, { pictures, ...(note ? { note } : {}), ...(kind ? { kind } : {}) }),
    onSuccess: (run) => queryClient.setQueryData(pageRunQuery(workspaceId, pageId).queryKey, run),
    // Another person's run is going: this editor watches that one.
    onError: (error) => {
      if (error instanceof ApiError && error.errorCode === "page_run_going") void readRun();
    },
  });
  const undo = useMutation({
    mutationFn: (runId: string) => undoPageRun(workspaceId, pageId).then(() => runId),
    onSuccess: async (runId) => {
      setDismissed(runId);
      await Promise.all([readPage(), readRun()]);
    },
  });
  // Still going for the editor until what it wrote is here: the page before it is never drawn again.
  return {
    going: going || (wrote !== null && read !== wrote),
    ended,
    dismiss: () => setDismissed(ended?.id ?? null),
    start: ask.mutateAsync,
    undo,
  };
}
export type PageRunState = ReturnType<typeof usePageRun>;

/** The dialog's form: an optional note, what kind of page, and whether the Designer makes pictures: yes for a page that has none yet. What was drawn is saved first, so the run starts from the page as the person sees it. */
export function useAskDesigner(
  run: Pick<PageRunState, "start">,
  hasPictures: boolean,
  flush: () => Promise<boolean>,
  onAsked: () => void,
) {
  const form = useAppForm<AskDesignerValues>({
    resolver: zodResolver(askDesignerSchema),
    defaultValues: { note: "", kind: null, pictures: !hasPictures },
  });
  const submit = form.handleSubmit(async (values) => {
    try {
      // The save's own failure is shown on the page, behind the dialog: it closes for it.
      if (await flush()) await run.start(values);
      onAsked();
    } catch (error) {
      form.setServerErrors(error, { fields: {} });
    }
  });
  return { form, submit, pending: form.formState.isSubmitting };
}
