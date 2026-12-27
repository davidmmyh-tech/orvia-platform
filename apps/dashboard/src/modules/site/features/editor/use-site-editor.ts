import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { filesKey } from "@/lib/files/files-queries";
import {
  EDITOR_SOURCE,
  type Language,
  type PreviewPlace,
  type ReadyMessage,
  type ShownPage,
  valueAt,
  withValue,
} from "@orvistra/templates";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FieldErrors, Resolver } from "react-hook-form";
import { previewLinkQuery, siteQuery, storeKey } from "../../shared/site-queries";
import { getSite, saveSite, type StoreSite } from "../../shared/site.service";
import {
  changesToSave,
  problemKey,
  problemsIn,
  SAVE_DELAY_MS,
  type Settings,
  settingsToShow,
} from "./editor.schema";
import type { Template } from "../../shared/template";
import { usePreviewFrame } from "../../shared/use-preview-frame";

/** The editor's data and logic (sites/editor.md). No markup. */

/** The site and the preview's address, read when the editor opens. */
export function useSite(workspaceId: string) {
  return { site: useQuery(siteQuery(workspaceId)), link: useQuery(previewLinkQuery(workspaceId)) };
}

/** The form's check: the template's own schema, each problem under its field as a message key. */
const resolverFor =
  (template: Template): Resolver<Settings> =>
  (values) => {
    const problems = problemsIn(template, values);
    if (problems.length === 0) return { values, errors: {} };
    let errors: Record<string, unknown> = {};
    for (const { path, rule } of problems)
      errors = withValue(errors, path, { type: rule, message: problemKey(rule) });
    return { values: {}, errors: errors as FieldErrors<Settings> };
  };

/**
 * Editing a site. Every change does two things at once and apart: the preview is sent the
 * settings as they are now and draws them in place, and a save is queued behind it. There is no
 * save button and no draft: saving says nothing unless it fails. One save runs at a time and
 * sends only the fields that differ from what the API last took, so a slow answer never undoes
 * what was typed after it was sent.
 */
export function useSiteEditor(
  workspaceId: string,
  site: StoreSite,
  template: Template,
  previewUrl: string | undefined,
  proposed: Readonly<Record<string, unknown>> | null = null,
) {
  const form = useAppForm<Settings>({
    defaultValues: site.settings,
    resolver: resolverFor(template),
    mode: "onChange",
  });
  // The form object is new on every render; its methods are not, and the callbacks below hang on those.
  const { getValues, setError, setValue, subscribe } = form;
  const queryClient = useQueryClient();
  const [language, setLanguage] = useState<Language>(site.facts.defaultLanguage);
  const { languages } = site.facts;
  const [pictures, setPictures] = useState(site.pictures);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [outOfDate, setOutOfDate] = useState(false);

  /** What the API last took, the values it refused as they are, and the save in flight. */
  const saved = useRef<Settings>(site.settings);
  const refused = useRef<Record<string, string>>({});
  const shownPictures = useRef(site.pictures);
  const shownModels = useRef(site.models);
  const shownVideos = useRef(site.videos);
  /** Lists with an item open: shown in the preview as typed, saved when the item is done with. */
  const held = useRef(new Set<string>());
  const running = useRef(false);
  /** The site changed under the editor: nothing more is sent from this one. */
  const stopped = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** A page of the preview has loaded: it is sent what is being edited (set below, once there is something to send). */
  const ready = useRef<(shown: Language) => void>(() => undefined);
  /** The page the preview shows, and the pages it can go to (sites/editor.md, "Every page"): the preview says, as the editor knows no template. */
  const [at, setAt] = useState<{ page: ShownPage | null; places: PreviewPlace[] }>({
    page: null,
    places: [],
  });
  const { setFrame, send } = usePreviewFrame(
    previewUrl,
    useCallback((message: ReadyMessage) => {
      setAt({ page: message.page, places: message.places });
      ready.current(message.language);
    }, []),
  );
  /** A proposal being looked at (sites/fill.md): laid over the settings in the preview only, never in the form and never saved from here. */
  const overlay = useRef(proposed);
  /** The settings as they are in the editor, to the preview: at once, saved or not. */
  const show = useCallback(() => {
    const values = getValues();
    let settings = settingsToShow(template, saved.current, values, problemsIn(template, values));
    for (const [path, value] of Object.entries(overlay.current ?? {}))
      settings = withValue(settings, path, value);
    send({
      source: EDITOR_SOURCE,
      type: "settings",
      template: template.key,
      version: template.version,
      settings,
      pictures: shownPictures.current,
      models: shownModels.current,
      videos: shownVideos.current,
    });
  }, [getValues, template, send]);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    if (running.current || stopped.current) return;
    running.current = true;
    try {
      // Again after each answer: what was typed while the save ran is sent next.
      for (;;) {
        const values = getValues();
        const changes = changesToSave(
          template,
          saved.current,
          values,
          problemsIn(template, values),
          refused.current,
        );
        for (const path of held.current) delete changes[path];
        if (Object.keys(changes).length === 0) return;
        try {
          const answer = await saveSite(workspaceId, {
            template: template.key,
            version: template.version,
            changes,
          });
          for (const [path, value] of Object.entries(changes))
            saved.current = withValue(saved.current, path, value);
          // A picture just chosen is the store's now: the preview may show it.
          shownPictures.current = answer.pictures;
          shownModels.current = answer.models;
          shownVideos.current = answer.videos;
          setPictures(answer.pictures);
          setSaveError(null);
          show();
          // Whether the store may be published can turn on what was saved (its policies): the API says, when the store is next looked at.
          void queryClient.invalidateQueries({ queryKey: storeKey(workspaceId), exact: true });
        } catch (error) {
          if (error instanceof ApiError && error.errorCode === "site_out_of_date") {
            stopped.current = true;
            return setOutOfDate(true);
          }
          const details =
            error instanceof ApiError && error.errorCode === "validation_failed"
              ? error.details.filter(({ field }) => Object.hasOwn(changes, field))
              : [];
          if (details.length === 0) return setSaveError(error);
          // Under its field, and not sent again until it is edited. The rest is tried again.
          for (const { field, rule } of details) {
            refused.current[field] = JSON.stringify(changes[field]);
            setError(field, { type: rule, message: problemKey(rule) });
          }
        }
      }
    } finally {
      running.current = false;
    }
  }, [getValues, setError, template, workspaceId, show, queryClient]);

  // The proposal is shown, or the store as it is: the preview is told at once.
  useEffect(() => {
    overlay.current = proposed;
    show();
  }, [proposed, show]);

  // Every change: the preview at once, the save a moment after the last one.
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: () => {
          show();
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void save(), SAVE_DELAY_MS);
        },
      }),
    [subscribe, show, save],
  );

  useEffect(() => {
    ready.current = (shown) => {
      // The text being edited is the language the preview shows, also after its own language link was followed.
      if (languages.includes(shown)) setLanguage(shown);
      show();
    };
  }, [show, languages]);

  // Leaving the editor: what waits is sent now.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      void save();
    },
    [save],
  );

  const commit = useCallback(() => void save(), [save]);
  /** Everything typed is the store's before something else reads the site (the fill action). */
  const flush = useCallback(async () => {
    await save();
    while (running.current) await new Promise((resolve) => setTimeout(resolve, 50));
  }, [save]);
  /**
   * What the team put in the site by itself while it is open here (a film just made): taken into
   * the form in place, so nothing being typed is lost. A setting changed here meanwhile keeps
   * what the person chose.
   */
  const take = useCallback(
    async (paths: readonly string[]) => {
      await flush();
      const [now] = await Promise.all([getSite(workspaceId), queryClient.invalidateQueries({ queryKey: filesKey(workspaceId) })]);
      if (stopped.current || now.template !== template.key) return;
      shownVideos.current = now.videos;
      for (const path of paths) {
        const value = valueAt(now.settings, path);
        if (!value || valueAt(getValues(), path) !== valueAt(saved.current, path)) continue;
        saved.current = withValue(saved.current, path, value);
        setValue(path, value as never);
      }
      show();
    },
    [flush, workspaceId, queryClient, template, getValues, setValue, show],
  );
  const hold = useCallback(
    (path: string, on: boolean) => void (on ? held.current.add(path) : held.current.delete(path)),
    [],
  );

  return {
    form,
    setFrame,
    language,
    /** The language whose text is edited: the preview goes to the same page in it. */
    setLanguage: (next: Language) => {
      setLanguage(next);
      send({ source: EDITOR_SOURCE, type: "show", language: next });
    },
    pictures,
    saveError,
    outOfDate,
    /** A choice, not typing (a switch, a picture, a list's Done): saved now, without the wait. */
    commit,
    flush,
    take,
    /** A list's item is open (or no longer): its list waits for Done or Cancel before it is saved. */
    hold,
    retry: () => {
      setSaveError(null);
      void save();
    },
    /** The preview goes to one of its pages: the one a group's settings show on, or the one picked. */
    showPage: (page: PreviewPlace) => send({ source: EDITOR_SOURCE, type: "show", page }),
    /** The page the preview shows (null until it says), and the pages it can go to. */
    shownPage: at.page,
    places: at.places,
  };
}

export type SiteEditor = ReturnType<typeof useSiteEditor>;
