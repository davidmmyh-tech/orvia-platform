import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { Clock, Search } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { searchScore, withRecent } from "../../lib/search-rules";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "../ui/command";

/** One thing the search can take a person to: a page, a section of one, a workspace, an action. */
export interface SearchEntry {
  /** Unique across all groups, and stable: recent entries are remembered by it. */
  id: string;
  label: string;
  /** Where it is, said after the label (for a section: its page). */
  hint?: string;
  icon?: ReactNode;
  /** What else finds it: its name in the other language, other words for it. */
  keywords?: readonly string[];
  onSelect: () => void;
}

export interface SearchGroup {
  heading: string;
  entries: readonly SearchEntry[];
}

const RECENT_MAX = 5;
const readRecent = (key: string): string[] => {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
};
const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
/** Typing in a field: "/" types a slash there, it does not open the search. */
const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * The app's command search (decided 2026-12-21): a button in the top bar, and ⌘K or Ctrl+K (or
 * "/" outside a field) anywhere, opens it. It lists only what the app hands it, so the app decides
 * what a person may see (their role, the flags, the workspace). Matches English and Arabic alike
 * (search-rules.ts). With nothing typed, the entries chosen last come first (\`recentKey\`, in this
 * browser only). Knows no router or API: choosing calls the entry's \`onSelect\`.
 */
export function CommandSearch({ groups, recentKey, className }: { groups: readonly SearchGroup[]; recentKey: string; className?: string }) {
  const { t } = useI18n<SharedKey>();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [recent, setRecent] = useState<string[]>(() => readRecent(recentKey));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.key === "k" || event.key === "K") && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((was) => !was);
      } else if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !typing(event.target)) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const byId = useMemo(() => new Map(groups.flatMap((group) => group.entries.map((entry) => [entry.id, entry] as const))), [groups]);
  // Only what may still be shown: a recent page the person lost access to is not offered.
  const recentEntries = recent.map((id) => byId.get(id)).filter((entry): entry is SearchEntry => !!entry);

  const choose = useCallback(
    (entry: SearchEntry) => {
      setOpen(false);
      setSearch("");
      const next = withRecent(recent, entry.id, RECENT_MAX);
      setRecent(next);
      try {
        window.localStorage.setItem(recentKey, JSON.stringify(next));
      } catch {
        // Remembering is a convenience: the search works without it.
      }
      entry.onSelect();
    },
    [recent, recentKey],
  );

  const item = (entry: SearchEntry, prefix: string) => (
    <CommandItem key={`${prefix}${entry.id}`} value={`${prefix}${entry.id}`} keywords={[entry.label, ...(entry.hint ? [entry.hint] : []), ...(entry.keywords ?? [])]} onSelect={() => choose(entry)}>
      {entry.icon ?? <Search aria-hidden />}
      <span className="min-w-0 truncate" dir="auto">
        {entry.label}
      </span>
      {entry.hint && <CommandShortcut className="truncate">{entry.hint}</CommandShortcut>}
    </CommandItem>
  );

  return (
    <>
      <Button variant="outline" size="sm" className={cn("gap-2 text-muted-foreground", className)} onClick={() => setOpen(true)} aria-label={t("ui.search.open")} aria-keyshortcuts={isMac() ? "Meta+K" : "Control+K"}>
        <Search aria-hidden />
        <span className="hidden sm:inline">{t("ui.search.open")}</span>
        <kbd className="hidden rounded border border-border bg-subtle px-1.5 font-sans text-[12px] sm:inline" dir="ltr">
          {isMac() ? "⌘K" : "Ctrl K"}
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSearch(""); }} title={t("ui.search.title")} description={t("ui.search.description")} commandProps={{ filter: searchScore, loop: true }}>
        <CommandInput placeholder={t("ui.search.placeholder")} dir="auto" value={search} onValueChange={setSearch} />
        <CommandList>
          <CommandEmpty>{t("ui.search.empty")}</CommandEmpty>
          {/* Recent only before anything is typed: then every entry is found once, in its own group. */}
          {search === "" && recentEntries.length > 0 && (
            <CommandGroup heading={t("ui.search.recent")}>{recentEntries.map((entry) => item({ ...entry, icon: <Clock aria-hidden /> }, "recent:"))}</CommandGroup>
          )}
          {groups
            .filter((group) => group.entries.length > 0)
            .map((group) => (
              <CommandGroup key={group.heading} heading={group.heading}>
                {group.entries.map((entry) => item(entry, ""))}
              </CommandGroup>
            ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
