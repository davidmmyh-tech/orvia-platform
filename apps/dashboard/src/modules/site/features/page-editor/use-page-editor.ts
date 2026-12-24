import { ApiError } from "@orvistra/api-client";
import { customPagePath, type Language, languagePrefix } from "@orvistra/templates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { pageQuery, pagesQuery } from "../../shared/pages-queries";
import {
  type PageSource,
  publishPage,
  type SavedPageDraft,
  savePageDraft,
  type StorePage,
  unpublishPage,
} from "../../shared/pages.service";
import { previewLinkQuery, siteQuery } from "../../shared/site-queries";
import type { StoreSite } from "../../shared/site.service";

/** The page editor's data and saving (sites/custom-pages.md). No markup and no canvas. */

/** How long after the last change a draft is saved. */
export const SAVE_DELAY_MS = 1200;

export function usePageData(workspaceId: string, pageId: string) {
  return {
    page: useQuery(pageQuery(workspaceId, pageId)),
    site: useQuery(siteQuery(workspaceId)),
    link: useQuery(previewLinkQuery(workspaceId)),
  };
}

export type SaveState = "saved" | "saving" | "failed";

/**
 * A page being edited: each language's draft is saved a moment after the last change, one save at
 * a time, naming the revision it was made from. Another person's save in between stops this
 * editor: nothing of theirs is written over. Visitors see nothing until Publish.
 */
export function usePageEditor(
  workspaceId: string,
  page: StorePage,
  site: StoreSite,
  previewUrl: string | undefined,
) {
  const queryClient = useQueryClient();
  const { defaultLanguage } = site.facts;
  const [language, setLanguage] = useState<Language>(defaultLanguage);
  /** Everything about the page but its content, as the API last answered it. */
  const [status, setStatus] = useState(page);
  const [sources, setSources] = useState(page.draft);
  const [removed, setRemoved] = useState<SavedPageDraft["removed"]>([]);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<unknown>(null);
  const [outOfDate, setOutOfDate] = useState(false);
  /** Something was changed and its save has not begun. */
  const [waiting, setWaiting] = useState(false);
  /** Changed since it was opened: what the Web designer replaced can no longer be put back. */
  const [touched, setTouched] = useState(false);

  const revision = useRef(page.revision);
  const pending = useRef<{ language: Language; source: PageSource } | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const run = useCallback(async () => {
    while (pending.current && !stopped.current) {
      const sent = pending.current;
      pending.current = null;
      setWaiting(false);
      setSaveState("saving");
      try {
        const answer = await savePageDraft(workspaceId, page.id, {
          language: sent.language,
          revision: revision.current,
          ...sent.source,
        });
        revision.current = answer.revision;
        setSources((now) => ({ ...now, [sent.language]: answer.source }));
        setStatus((now) => ({ ...now, state: answer.state, missing: answer.missing }));
        setRemoved(answer.removed);
        setSaveError(null);
        setSaveState("saved");
      } catch (error) {
        setSaveState("failed");
        if (error instanceof ApiError && error.errorCode === "page_changed") {
          stopped.current = true;
          return setOutOfDate(true);
        }
        // Kept, unless something newer was drawn meanwhile: Retry or the next change sends it.
        pending.current ??= sent;
        return setSaveError(error);
      }
    }
  }, [workspaceId, page.id]);

  /** What waits is sent now. True: the draft on the server is what is on the screen. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    while (running.current) await running.current;
    running.current = run().finally(() => (running.current = null));
    await running.current;
    return pending.current === null && !stopped.current;
  }, [run]);

  const change = useCallback(
    (source: PageSource) => {
      pending.current = { language, source };
      setWaiting(true);
      setTouched(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [language, flush],
  );

  // Leaving: what waits is sent, and the list is read again.
  useEffect(
    () => () => {
      void flush().then(() =>
        queryClient.invalidateQueries({ queryKey: pagesQuery(workspaceId).queryKey }),
      );
    },
    [flush, queryClient, workspaceId],
  );

  const publish = useMutation({
    mutationFn: async (to: "public" | "draft") => {
      if (to === "draft") return unpublishPage(workspaceId, page.id);
      // A draft that could not be saved is not what the person approved: the save's own failure is what is shown.
      return (await flush()) ? publishPage(workspaceId, page.id, revision.current) : null;
    },
    onSuccess: (answer) => {
      if (answer) setStatus(answer);
    },
  });

  const path = `${languagePrefix(language, defaultLanguage)}${customPagePath(status.slug)}`;
  return {
    language,
    /** The other language's page: only once this one is saved, or it would be lost with its canvas. */
    showLanguage: async (next: Language) => {
      if (await flush()) {
        setRemoved([]);
        setLanguage(next);
      }
    },
    sources,
    source: sources[language],
    /** Another language that has a page, to start this one from. */
    other:
      (["en", "ar"] as const).find(
        (one) => one !== language && site.facts.languages.includes(one) && sources[one] !== null,
      ) ?? null,
    startFrom: (from: Language | null) => {
      const source = (from && sources[from]) || { html: "", css: "" };
      setSources((now) => ({ ...now, [language]: source }));
      if (from) change(source);
    },
    status,
    setStatus,
    change,
    flush,
    saveState,
    waiting,
    touched,
    saveError,
    retry: () => void flush(),
    outOfDate,
    removed,
    publish,
    previewHref: previewUrl ? `${previewUrl}${path}` : undefined,
  };
}

export type PageEditorState = ReturnType<typeof usePageEditor>;
