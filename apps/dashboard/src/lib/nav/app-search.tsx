import type { Locale } from "@orvistra/i18n";
import { CommandSearch, type SearchGroup } from "@orvistra/ui/app/command-search";
import { currentTheme, setTheme } from "@orvistra/ui/app/theme-switch";
import { useRouter } from "@tanstack/react-router";
import { Building2, CreditCard, Languages, LogOut, MessageSquarePlus, Moon, Settings, User, Users } from "lucide-react";
import { useMemo } from "react";
import { type MessageKey, messages, useT } from "../i18n";
import type { Me } from "../session";
import { useLanguage } from "../use-language";
import { type NavContext, pagesFor } from "./workspace-pages";

type Account = Me["accounts"][number];

/** A label in both languages: the one shown, and the other as a word that also finds it. */
const both = (key: MessageKey, locale: Locale) => [messages[locale === "ar" ? "en" : "ar"][key]];

/**
 * The dashboard's command search (decided 2026-12-21): what the side menu and the user menu offer,
 * by the same rules (workspace-pages.ts for the workspace; the account's pages by role), the places
 * inside a page, the person's other workspaces, and a few actions. Found by English or Arabic
 * whatever the page's language. UI only.
 */
export function AppSearch({ me, workspaceId, account, nav, onSignOut }: { me: Me; workspaceId: string | null; account: Account | undefined; nav: NavContext; onSignOut: () => void }) {
  const { t, locale } = useT();
  const router = useRouter();
  const { setLanguage } = useLanguage();
  const go = (to: string, params: Record<string, string> = {}, search?: Record<string, string>) => () => void router.navigate({ to, params, ...(search ? { search } : {}) } as never);

  const groups = useMemo<SearchGroup[]>(() => {
    const out: SearchGroup[] = [];
    if (workspaceId) {
      const pages = pagesFor(nav);
      const params = { workspaceId };
      out.push({
        heading: t("nav.search.workspace"),
        entries: pages.flatMap((page) => [
          { id: `page.${page.id}`, label: t(page.label), icon: <page.icon aria-hidden />, keywords: both(page.label, locale), onSelect: go(page.to, params, page.search) },
          ...(page.children ?? [])
            .filter((child) => child.show?.(nav) ?? true)
            .map((child) => ({ id: `page.${child.id}`, label: t(child.label), hint: t(page.label), icon: <page.icon aria-hidden />, keywords: [...both(child.label, locale), t(page.label), ...both(page.label, locale)], onSelect: go(child.to, params) })),
        ]),
      });
      out.push({
        heading: t("nav.search.sections"),
        entries: pages.flatMap((page) =>
          (page.sections ?? []).map((section) => ({ id: `section.${page.id}.${section.id}`, label: t(section.label), hint: t(page.label), icon: <page.icon aria-hidden />, keywords: [...both(section.label, locale), t(page.label), ...both(page.label, locale)], onSelect: go(page.to, params, section.search) })),
        ),
      });
    }
    // The account's pages, by the same rules as the user menu: members and workspaces for its owner and admins, billing and its settings by role.
    const accountEntries = [{ id: "profile", label: t("nav.profile"), icon: <User aria-hidden />, keywords: both("nav.profile", locale), onSelect: go("/settings/profile") }];
    if (account && (account.role === "owner" || account.role === "admin")) {
      const params = { accountId: account.id };
      accountEntries.push(
        { id: "members", label: t("nav.members"), icon: <Users aria-hidden />, keywords: both("nav.members", locale), onSelect: go("/accounts/$accountId/members", params) },
        { id: "workspaces", label: t("nav.workspaces"), icon: <Building2 aria-hidden />, keywords: both("nav.workspaces", locale), onSelect: go("/accounts/$accountId/workspaces", params) },
        { id: "billing", label: t("nav.billing"), icon: <CreditCard aria-hidden />, keywords: both("nav.billing", locale), onSelect: go("/accounts/$accountId/billing", params) },
      );
    }
    if (account?.role === "owner") {
      const params = { accountId: account.id };
      accountEntries.push(
        { id: "plans", label: t("nav.search.plans"), icon: <CreditCard aria-hidden />, keywords: both("nav.search.plans", locale), onSelect: go("/accounts/$accountId/billing/plans", params) },
        { id: "account", label: t("nav.account"), icon: <Settings aria-hidden />, keywords: both("nav.account", locale), onSelect: go("/accounts/$accountId/settings", params) },
      );
    }
    out.push({ heading: t("nav.search.account"), entries: accountEntries });
    // Every workspace the person can open, the current one left out.
    out.push({
      heading: t("nav.search.workspaces"),
      entries: me.workspaces.filter((each) => each.id !== workspaceId).map((each) => ({ id: `workspace.${each.id}`, label: each.name, hint: t("nav.search.open"), icon: <Building2 aria-hidden />, onSelect: go("/w/$workspaceId", { workspaceId: each.id }) })),
    });
    const other: Locale = locale === "ar" ? "en" : "ar";
    out.push({
      heading: t("nav.search.actions"),
      entries: [
        ...(workspaceId ? [{ id: "action.newChat", label: t("nav.search.newChat"), icon: <MessageSquarePlus aria-hidden />, keywords: both("nav.search.newChat", locale), onSelect: go("/w/$workspaceId/chat", { workspaceId }) }] : []),
        // Read when chosen: the theme may have changed since the list was made.
        { id: "action.theme", label: t("nav.search.theme"), icon: <Moon aria-hidden />, keywords: [...both("nav.search.theme", locale), t("common.theme.dark"), t("common.theme.light")], onSelect: () => setTheme(currentTheme() === "dark" ? "light" : "dark") },
        { id: "action.language", label: t(`nav.search.language.${other}`), icon: <Languages aria-hidden />, keywords: [...both(`nav.search.language.${other}`, locale), "English", "العربية"], onSelect: () => setLanguage(other) },
        { id: "action.signOut", label: t("nav.signOut"), icon: <LogOut aria-hidden />, keywords: both("nav.signOut", locale), onSelect: onSignOut },
      ],
    });
    return out;
    // `go` and `setLanguage` are new each render but do the same; the entries follow what decides them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.workspaces, workspaceId, account, nav, locale, t, onSignOut]);

  return <CommandSearch groups={groups} recentKey={`orvistra.search.recent.${me.user.id}`} />;
}
