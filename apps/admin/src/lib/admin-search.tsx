import { CommandSearch, type SearchGroup } from "@orvistra/ui/app/command-search";
import { currentTheme, setTheme } from "@orvistra/ui/app/theme-switch";
import { useRouter } from "@tanstack/react-router";
import { LogOut, Moon } from "lucide-react";
import { useMemo } from "react";
import { pagesFor, seenBy, type StaffRole } from "./admin-pages";

/**
 * The admin's command search (decided 2026-12-21): the pages the side menu offers this staff
 * member (admin-pages.ts), the pages under them by the same role rule, and two actions. English
 * only. UI only.
 */
export function AdminSearch({ role, staffId, onSignOut }: { role: StaffRole; staffId: string; onSignOut: () => void }) {
  const router = useRouter();
  const groups = useMemo<SearchGroup[]>(() => {
    const go = (to: string, search?: Record<string, undefined>) => () => void router.navigate({ to, ...(search ? { search } : {}) } as never);
    return [
      {
        heading: "Pages",
        entries: pagesFor(role).flatMap((page) => [
          { id: page.id, label: page.label, icon: <page.icon aria-hidden />, keywords: page.keywords, onSelect: go(page.to, page.search) },
          ...(page.children ?? []).filter((child) => seenBy(role, child)).map((child) => ({ id: child.id, label: child.label, hint: page.label, icon: <page.icon aria-hidden />, keywords: child.keywords, onSelect: go(child.to) })),
        ]),
      },
      {
        heading: "Actions",
        entries: [
          // Read when chosen: the theme may have changed since the list was made.
          { id: "action.theme", label: "Switch light and dark", icon: <Moon aria-hidden />, keywords: ["theme", "dark mode", "light mode"], onSelect: () => setTheme(currentTheme() === "dark" ? "light" : "dark") },
          { id: "action.signOut", label: "Sign out", icon: <LogOut aria-hidden />, keywords: ["log out"], onSelect: onSignOut },
        ],
      },
    ];
  }, [role, router, onSignOut]);
  return <CommandSearch groups={groups} recentKey={`orvistra.admin.search.recent.${staffId}`} />;
}
