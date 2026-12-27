import { EDITOR_SOURCE, isTemplateKey, type Localized, templates } from "@orvistra/templates";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { queryClient } from "@/lib/api";
import {
  previewLinkKey,
  previewLinkQuery,
  siteFillKey,
  siteTemplatesKey,
  siteTemplatesQuery,
  storeKey,
} from "../../shared/site-queries";
import {
  chooseSiteTemplate,
  type SiteTemplates,
  startSiteFill,
  type TemplateKey,
} from "../../shared/site.service";
import { usePreviewFrame } from "../../shared/use-preview-frame";

/** Choosing the store's template (sites/templates.md, "Changing template"). No markup. */

export type OfferedTemplate = SiteTemplates["templates"][number] & {
  key: TemplateKey;
  name: Localized;
  summary: Localized;
  productTypes: Localized[];
};

/** What the API offers with each one's name, summary and the products it is made for, or null when it offers one this page is too old to know. */
export function offeredTemplates(data: SiteTemplates): OfferedTemplate[] | null {
  const known = data.templates.flatMap((item) =>
    isTemplateKey(item.key) && templates[item.key].version === item.version
      ? [
          {
            ...item,
            key: item.key,
            name: templates[item.key].name,
            summary: templates[item.key].summary,
            productTypes: templates[item.key].productTypes,
          },
        ]
      : [],
  );
  return known.length === data.templates.length ? known : null;
}

export function useTemplates(workspaceId: string) {
  return {
    offer: useQuery(siteTemplatesQuery(workspaceId)),
    link: useQuery(previewLinkQuery(workspaceId)),
  };
}

/**
 * The template being looked at, and the preview showing the store in it: the store's real page,
 * sent the template and the settings the store would have there. Nothing is saved by looking.
 */
export function useTemplatePreview(
  offered: readonly OfferedTemplate[],
  current: string,
  previewUrl: string | undefined,
) {
  const [key, setKey] = useState(current);
  const looked =
    offered.find((item) => item.key === key) ??
    offered.find((item) => item.key === current) ??
    offered[0]!;
  // Each page the frame loads draws the store as it is, and is told what is being looked at.
  const [loads, setLoads] = useState(0);
  const { setFrame, send } = usePreviewFrame(
    previewUrl,
    useCallback(() => setLoads((count) => count + 1), []),
  );
  useEffect(() => {
    if (loads > 0)
      send({
        source: EDITOR_SOURCE,
        type: "settings",
        template: looked.key,
        version: looked.version,
        settings: looked.settings,
        pictures: looked.pictures,
        models: looked.models,
        videos: looked.videos,
      });
  }, [loads, looked, send]);
  return { looked, look: setKey, setFrame };
}

/**
 * After a change of template: the Web designer writes the store's texts in the new one, reusing
 * what it said in the one before (fill.md, "After changing template"). The run is the editor's
 * like any other: its answer is kept where the editor reads it.
 */
export function useAdaptTexts(workspaceId: string) {
  const adapt = useMutation({
    mutationFn: ({ to, from }: { to: OfferedTemplate; from: TemplateKey }) =>
      startSiteFill(workspaceId, { template: to.key, version: to.version, from, pictures: false }),
    onSuccess: (run) => queryClient.setQueryData(siteFillKey(workspaceId), run),
  });
  return {
    adapt: (to: OfferedTemplate, from: TemplateKey) => adapt.mutate({ to, from }),
    pending: adapt.isPending,
    started: adapt.isSuccess,
    error: adapt.error,
  };
}

/**
 * The change itself. It decides what the public sees, so it waits for the API. `onDone` is told
 * the template the store left, read as the change is asked for: once it is made, the page already
 * says the new one.
 */
export function useChooseTemplate(workspaceId: string, onDone: (left: TemplateKey) => void) {
  const change = useMutation({
    mutationFn: ({ key }: { key: TemplateKey; left: TemplateKey }) => chooseSiteTemplate(workspaceId, key),
    onSuccess: (answer, { left }) => {
      queryClient.setQueryData(siteTemplatesKey(workspaceId), answer);
      // The site and its custom pages are drawn by the template: what was read of them is read again. The preview's link is the same.
      const same = [siteTemplatesKey(workspaceId), previewLinkKey(workspaceId)].map((queryKey) =>
        JSON.stringify(queryKey),
      );
      void queryClient.invalidateQueries({
        queryKey: storeKey(workspaceId),
        predicate: ({ queryKey }) => !same.includes(JSON.stringify(queryKey)),
      });
      onDone(left);
    },
  });
  return {
    choose: (key: TemplateKey, left: TemplateKey) => change.mutate({ key, left }),
    pending: change.isPending,
    error: change.error,
    reset: () => change.reset(),
  };
}
