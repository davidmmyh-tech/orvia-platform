import { useCallback, useEffect, useState } from "react";
import { NAV_GROUPS, type NavGroup } from "./workspace-pages";

/** Where this browser keeps which side-menu groups the person opened or closed. */
const NAV_GROUPS_KEY = "orvistra.nav.groups";

type Choices = Partial<Record<NavGroup, boolean>>;

function readChoices(): Choices {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(NAV_GROUPS_KEY) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(NAV_GROUPS.flatMap((group) => {
      const open = (saved as Record<string, unknown>)[group];
      return typeof open === "boolean" ? [[group, open]] : [];
    }));
  } catch {
    return {};
  }
}

const withOpen = (choices: Choices, group: NavGroup | undefined): Choices =>
  group && !choices[group] ? { ...choices, [group]: true } : choices;

/**
 * Which side-menu groups are open (decided 2026-12-22): what the person chose, kept in this
 * browser; a group they never touched is open only while it holds the page they are on, and
 * reaching a page opens its group, so the current page is never hidden. The "soon" group is not
 * asked about: it is always open (root-route.tsx).
 */
export function useNavGroups(currentGroup: NavGroup | undefined) {
  const [choices, setChoices] = useState<Choices>(() => withOpen(readChoices(), currentGroup));
  // Reaching a page in another group opens it (state adjusted while rendering, not in an effect).
  const [seenGroup, setSeenGroup] = useState(currentGroup);
  if (currentGroup !== seenGroup) {
    setSeenGroup(currentGroup);
    setChoices(withOpen(choices, currentGroup));
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(NAV_GROUPS_KEY, JSON.stringify(choices));
    } catch {
      // Storage refused (private mode, full): the menu still works, it just forgets.
    }
  }, [choices]);

  const isOpen = useCallback((group: NavGroup) => choices[group] ?? group === currentGroup, [choices, currentGroup]);
  const setOpen = useCallback((group: NavGroup, open: boolean) => setChoices((saved) => ({ ...saved, [group]: open })), []);
  return { isOpen, setOpen };
}
