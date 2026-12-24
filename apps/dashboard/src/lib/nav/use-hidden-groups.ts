import { useCallback, useEffect, useMemo, useState } from "react";
import { NAV_GROUPS, type NavGroup } from "./workspace-pages";

/** Where this browser keeps which side-menu groups the person chose to hide, by workspace. */
const HIDDEN_GROUPS_KEY = "orvistra.nav.hidden";

type Saved = Record<string, NavGroup[]>;

function readSaved(): Saved {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(HIDDEN_GROUPS_KEY) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(
      Object.entries(saved as Record<string, unknown>).flatMap(([workspaceId, groups]) => {
        // A group this app no longer has is dropped, so an old choice never hides a new one.
        const known = Array.isArray(groups) ? NAV_GROUPS.filter((group) => groups.includes(group)) : [];
        return known.length > 0 ? [[workspaceId, known]] : [];
      }),
    );
  } catch {
    return {};
  }
}

/**
 * The side-menu groups a person chose to hide in a workspace (decided 2026-12-24, the owner: a
 * person shows only what they use). Their own choice, never automatic: nothing is hidden until
 * they hide it, whatever the plan, and a group added later shows. Looks only: the pages stay, open
 * by their address and from the search, and the API is asked nothing. Kept in this browser, per
 * workspace, since one workspace may run a store and another only marketing.
 */
export function useHiddenGroups(workspaceId: string | undefined) {
  const [saved, setSaved] = useState<Saved>(readSaved);

  useEffect(() => {
    try {
      window.localStorage.setItem(HIDDEN_GROUPS_KEY, JSON.stringify(saved));
    } catch {
      // Storage refused (private mode, full): the menu still works, it just forgets.
    }
  }, [saved]);

  const hidden = useMemo(() => (workspaceId ? saved[workspaceId] : undefined) ?? [], [saved, workspaceId]);
  const isHidden = useCallback((group: NavGroup) => hidden.includes(group), [hidden]);
  const setHidden = useCallback(
    (group: NavGroup, hide: boolean) => {
      if (!workspaceId) return;
      setSaved((all) => {
        const rest = (all[workspaceId] ?? []).filter((each) => each !== group);
        const next = hide ? [...rest, group] : rest;
        const others = Object.fromEntries(Object.entries(all).filter(([id]) => id !== workspaceId));
        return next.length > 0 ? { ...others, [workspaceId]: next } : others;
      });
    },
    [workspaceId],
  );
  return { isHidden, setHidden, any: hidden.length > 0 };
}
