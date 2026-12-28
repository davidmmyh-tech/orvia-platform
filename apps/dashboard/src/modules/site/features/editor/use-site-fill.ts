import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWorkEnded } from "@/lib/flow/work-ended";
import { isFillRunning, siteFillKey, siteFillQuery, siteKey } from "../../shared/site-queries";
import {
  approveSiteProposal,
  discardSiteProposal,
  type SiteFill,
  startSiteFill,
} from "../../shared/site.service";
import { fillSchema, type FillValues, type PictureOffer } from "./fill.schema";

const NO_VIDEOS: SiteFill["videos"] = [];

/** The fill action in the editor (sites/fill.md): asking for a run, watching it, and telling how it ended. No markup. */

/**
 * The store's runs as this page sees them. A run is the worker's, so it is asked about while it
 * goes; when one this page watched ends, the page says how, and a run that wrote something makes
 * the editor read the site again. A run that ended before the page was opened is not told of.
 */
export function useSiteFill(workspaceId: string, template: { key: string; version: number }) {
  const queryClient = useQueryClient();
  const fill = useQuery(siteFillQuery(workspaceId));
  const latest = fill.data ?? null;
  const running = isFillRunning(latest);
  useWorkEnded(workspaceId, running);
  const [watched, setWatched] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (running && latest && watched !== latest.id) setWatched(latest.id);
  /** On a public store a run writes nothing: what it made waits here until the person approves or discards it. */
  const proposal = latest?.proposal === "open" ? latest : null;
  // A run that became a proposal is told by the proposal, not as a draft that was written.
  const ended: SiteFill | null =
    latest &&
    !running &&
    latest.proposal === null &&
    watched === latest.id &&
    dismissed !== latest.id
      ? latest
      : null;
  // A proposal that arrived while this page watched names pictures the page has not read yet.
  const wrote =
    ended?.status === "done" ? ended.id : proposal && watched === proposal.id ? proposal.id : null;

  // What the run wrote is the site's now (or its proposal's pictures are there to show): the editor starts again from it.
  useEffect(() => {
    if (wrote) void queryClient.invalidateQueries({ queryKey: siteKey(workspaceId), exact: true });
  }, [wrote, queryClient, workspaceId]);

  const ask = useMutation({
    mutationFn: (input: { group: string | null; note: string; pictures: boolean; videos: boolean; videoPhotos: string[]; fresh: boolean }) =>
      startSiteFill(workspaceId, {
        template: template.key,
        version: template.version,
        pictures: input.pictures,
        ...(input.fresh ? { fresh: true } : {}),
        ...(input.videos ? { videos: true } : {}),
        ...(input.videoPhotos.length > 0 ? { videoPhotos: input.videoPhotos } : {}),
        ...(input.group ? { group: input.group } : {}),
        ...(input.note ? { note: input.note } : {}),
      }),
    onSuccess: (run) => queryClient.setQueryData(siteFillKey(workspaceId), run),
    // Another run is going (another person's, or another tab's): this page watches that one.
    onError: (error) => {
      if (error instanceof ApiError && error.errorCode === "site_fill_running")
        void queryClient.invalidateQueries({ queryKey: siteFillKey(workspaceId), exact: true });
    },
  });

  const [decided, setDecided] = useState<"approve" | "discard" | null>(null);
  // Deciding changes what the public sees, so it waits for the API. Approved: the editor reads the site again.
  const decide = useMutation({
    mutationFn: (input: { fillId: string; how: "approve" | "discard" }) =>
      input.how === "approve"
        ? approveSiteProposal(workspaceId, input.fillId)
        : discardSiteProposal(workspaceId, input.fillId),
    onSuccess: async (run, input) => {
      // Approved: the site is read again before the form opens, so nothing is typed over what was just applied.
      if (input.how === "approve")
        await queryClient.invalidateQueries({ queryKey: siteKey(workspaceId), exact: true });
      setDecided(input.how);
      queryClient.setQueryData(siteFillKey(workspaceId), run);
    },
    // It may have been decided elsewhere meanwhile: the page reads how it stands.
    onError: () =>
      void queryClient.invalidateQueries({ queryKey: siteFillKey(workspaceId), exact: true }),
  });

  return {
    proposal,
    /** The whole site was drafted in this template: asking for all of it is asking for another draft. */
    drafted: latest?.status === "done" && (latest.proposal === null || latest.proposal === "applied") && latest.group === null && latest.template === template.key,
    /** The films the store's places still wait on: none of them is asked for again. */
    waitingVideos: latest?.videos ?? NO_VIDEOS,
    decide: (how: "approve" | "discard") => proposal && decide.mutate({ fillId: proposal.id, how }),
    /** Which of the two is running, for its button. */
    deciding: decide.isPending ? decide.variables.how : null,
    decideError: decide.error,
    /** The answer just given, said until it is dismissed or another proposal comes. */
    decided: proposal === null && !running ? decided : null,
    dismissDecided: () => setDecided(null),
    /** Until the last run is known, none is offered: one may be going. */
    known: !fill.isPending,
    running,
    ended,
    dismiss: () => setDismissed(ended?.id ?? null),
    start: ask.mutateAsync,
  };
}
export type SiteFillState = ReturnType<typeof useSiteFill>;

/**
 * The form in the dialog: an optional note. What was typed in the editor is saved first, so the
 * run reads the site as the person sees it; a refusal stays in the dialog, in words.
 */
export function useFillForm(
  group: string | null,
  fresh: boolean,
  pictures: PictureOffer | null,
  videos: { on: boolean } | null,
  fill: Pick<SiteFillState, "start">,
  flush: () => Promise<void>,
  onAsked: () => void,
) {
  const form = useAppForm<FillValues>({
    resolver: zodResolver(fillSchema),
    defaultValues: { note: "", pictures: pictures?.on ?? false, videos: videos?.on ?? false, videoPhotos: [] },
  });
  const submit = form.handleSubmit(async (values) => {
    try {
      await flush();
      await fill.start({
        group,
        fresh,
        note: values.note,
        pictures: pictures !== null && values.pictures,
        videos: videos !== null && values.videos,
        videoPhotos: values.videoPhotos.map((photo) => photo.id),
      });
      onAsked();
    } catch (error) {
      form.setServerErrors(error, { fields: {} });
    }
  });
  const [asksPictures, asksVideos] = form.watch(["pictures", "videos"]);
  const photos = form.watch("videoPhotos");
  return {
    form,
    submit,
    photos,
    setPhotos: (next: FillValues["videoPhotos"]) => form.setValue("videoPhotos", next),
    pending: form.formState.isSubmitting,
    /** What the switches ask for as they stand, for the list of what may be made. */
    asks: { pictures: pictures !== null && asksPictures, videos: videos !== null && asksVideos },
  };
}
