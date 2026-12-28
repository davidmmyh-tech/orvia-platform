import {
  AppShell as Shell,
  BrandMark,
  brandLinkClassName,
  sideNavLinkClassName,
  SideNavGroup,
} from "@orvistra/ui/app/app-shell";
import { FullPageError } from "@orvistra/ui/app/full-page-error";
import { Badge } from "@orvistra/ui/ui/badge";
import { Toaster } from "@orvistra/ui/ui/sonner";
import { useQuery } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppSearch } from "./lib/nav/app-search";
import { onboardingHold } from "./lib/onboarding";
import { MenuSettingsDialog } from "./lib/nav/menu-settings.dialog";
import { useHiddenGroups } from "./lib/nav/use-hidden-groups";
import { useNavGroups } from "./lib/nav/use-nav-groups";
import { useNavContext } from "./lib/nav/use-nav-context";
import { currentPageId, navGroupsFor, type WorkspacePage } from "./lib/nav/workspace-pages";
import { AccountBanners, AccountSuspended, openWhileSuspended } from "./lib/account-status";
import { GiftNotice } from "./lib/gift-notice";
import { UsageMenu } from "./lib/usage-menu";
import { useFlag } from "./lib/flags";
import { queryClient } from "./lib/api";
import { currentAccountId, currentWorkspaceId } from "./lib/current-account";
import { useT } from "./lib/i18n";
import { homeWorkspace, type Me, meQuery, signOut } from "./lib/session";
import { LockedBanner } from "./lib/locked-banner";
import { isGoLivePage, MarketingBanner, shellSaysGoLive } from "./lib/marketing-banner";
import { UserMenu } from "./lib/user-menu";
import { WorkspaceMenu } from "./lib/workspace-menu";
import { DraftToasts, OrdersBadge } from "./modules/catalog";
import { InboxMenu, MessagesBadge } from "./modules/inbox";
import { DesignToasts } from "./modules/site";
import { HelpMenu } from "./modules/support";
import { TasksBadge, TaskToasts } from "./modules/team";
import { useLiveConnection } from "./lib/realtime";

/** The root renders pages only. Signed-in pages sit under signedInRoute; sign-in and sign-up under the root. */
export const rootRoute = createRootRoute({ component: Outlet });

/**
 * The signed-in layout (design/UserDashboard.dc.html): a top bar with the workspace being worked
 * in, the account's AI credits left and the light/dark switch, a side bar with the workspace's pages in their groups (Home, then setup, work, social, store, selling, coming soon), and the person's menu at its foot, which also
 * holds managing the account: Members and Workspaces for the owner and admins of the workspace's
 * account, its settings for its owner.
 */
function AppShell() {
  const { t, setLocale, locale } = useT();
  const router = useRouter();
  const me = useMe();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const last = homeWorkspace(me);
  const workspaceId = currentWorkspaceId(me, pathname, last);
  const accountId = currentAccountId(me, pathname, last);
  const current = me.accounts.find((a) => a.id === accountId);
  const role = current?.role;
  // On a locked workspace's own pages: it is read, not changed (billing/renewing-lines.md).
  const lockedWorkspace = pathname.startsWith("/w/")
    ? me.workspaces.find((w) => w.id === workspaceId && w.locked)
    : undefined;
  const suspension =
    current?.suspension && !openWhileSuspended(pathname) ? current.suspension : null;
  const ownedAccountId = me.accounts.find((a) => a.role === "owner")?.id ?? null;
  // What decides the workspace's pages, for the side menu and the search alike; the shell's own parts go with the same flags.
  const nav = useNavContext(role);
  const { team: teamOpen, brand: brandOpen, sites: sitesOpen, messages: messagesOpen } = nav.flags;
  const supportOpen = useFlag("support_chat");
  const chatOpen = useFlag("ai_chat");
  // One live connection for the signed-in page (realtime.md): modules hear from it what to read again.
  useLiveConnection((messagesOpen && sitesOpen) || supportOpen || chatOpen);
  const menu = useMemo(() => navGroupsFor(nav), [nav]);
  // One page is marked at a time: the deepest the address is under (Tasks, not Your team above it).
  const currentId = workspaceId ? currentPageId([...menu.top, ...menu.groups.flatMap((group) => group.pages)], workspaceId, pathname) : null;
  const currentGroup = menu.groups.find((group) => group.pages.some((page) => page.id === currentId))?.id;
  const groups = useNavGroups(currentGroup);
  // What the person chose not to see in this workspace's menu (use-hidden-groups.ts). The group of the page they are on still shows: the current page is never hidden.
  const hiding = useHiddenGroups(workspaceId ?? undefined);
  const shownGroups = menu.groups.filter((group) => !hiding.isHidden(group.id) || group.id === currentGroup);
  const [customizing, setCustomizing] = useState(false);
  // A campaign's page is edge to edge: its header stays and what is under it scrolls.
  // So is the team room, and the Team chat: its list beside the open chat.
  // And a site's editors: its settings beside the store's own page, and a custom page on its canvas.
  // Onboarding has its steps alone: no side menu or search to lead away from them (onboarding.md).
  const onboarding = /^\/w\/[^/]+\/onboarding\/?$/.test(pathname);
  const flush = /^\/w\/[^/]+(\/|\/(chat|campaigns\/[^/]+|team|website\/editor|website\/pages\/[^/]+)\/?)?$/.test(pathname) && !suspension;
  // A site's editors have the whole screen: no side menu and no top bar, only their own way back (sites/editor.md, "The screen").
  // Not while one is closed: its page then only says so, and the menu is the way on.
  const pagesOpen = useFlag("site_pages");
  const alone =
    sitesOpen &&
    !suspension &&
    (/^\/w\/[^/]+\/website\/editor\/?$/.test(pathname) || (pagesOpen && /^\/w\/[^/]+\/website\/pages\/[^/]+\/?$/.test(pathname)));
  const leave = async () => {
    await signOut();
    await router.navigate({ to: "/sign-in", search: { redirect: undefined, notice: undefined } });
  };

  // The dashboard opens in the language saved on the profile.
  useEffect(() => {
    setLocale(me.user.locale);
  }, [me.user.id, me.user.locale, setLocale]);

  return (
    <Shell
      layout="side"
      flush={flush}
      alone={alone}
      navLabel={t("nav.label")}
      brand={
        <Link to="/" className={brandLinkClassName}>
          <BrandMark name={t("app.name")} />
        </Link>
      }
      topBar={
        <>
          <WorkspaceMenu me={me} currentId={workspaceId} />
          <div className="ms-auto flex items-center gap-2">
            {!onboarding && <AppSearch me={me} workspaceId={workspaceId ?? null} account={current} nav={nav} onSignOut={() => void leave()} />}
            {/* The plan, credits and storage as one item (decided 2026-12-23); light and dark are in the user's menu. The plan's state is
                not a banner over every page (owner, 2026-12-21); on the go-live pages the marketing notice says it instead. */}
            {current && (
              <UsageMenu account={current} workspaceId={workspaceId ?? null} showPlan={!(isGoLivePage(pathname) && !current.usage.includesMarketing)} showStorage={brandOpen} />
            )}
            {/* Shoppers' new messages across every workspace, not only this one (sites/messages.md). */}
            {messagesOpen && sitesOpen && <InboxMenu currentId={workspaceId ?? null} />}
            {/* Orvistra's support, from any page; a new conversation keeps the workspace it was written from (support-chat.md). */}
            {supportOpen && <HelpMenu workspaceId={workspaceId ?? me.workspaces[0]?.id ?? null} />}
          </div>
        </>
      }
      nav={
        // The workspace's pages in their groups, from the one list the command search reads too (lib/nav/workspace-pages.ts).
        workspaceId && !onboarding && (
          <>
            {menu.top.map((page) => (
              <PageLink key={page.id} page={page} workspaceId={workspaceId} current={page.id === currentId} />
            ))}
            {shownGroups.map((group) => (
              <SideNavGroup
                key={group.id}
                label={t(`nav.group.${group.id}`)}
                // What is coming soon is always in view: its heading closes nothing (owner, 2026-12-26).
                {...(group.id === "soon" ? {} : { open: groups.isOpen(group.id), onOpenChange: (open: boolean) => groups.setOpen(group.id, open) })}
                // Tasks and orders waiting and new messages still show on a closed group.
                hint={
                  group.pages.some((page) => page.id === "tasks" || page.id === "orders" || page.id === "messages") ? (
                    <>
                      {group.pages.some((page) => page.id === "tasks") && <TasksBadge workspaceId={workspaceId} />}
                      {group.pages.some((page) => page.id === "orders") && <OrdersBadge workspaceId={workspaceId} />}
                      {group.pages.some((page) => page.id === "messages") && <MessagesBadge workspaceId={workspaceId} />}
                    </>
                  ) : undefined
                }
              >
                {group.pages.map((page) => (
                  <PageLink key={page.id} page={page} workspaceId={workspaceId} current={page.id === currentId} />
                ))}
              </SideNavGroup>
            ))}
          </>
        )
      }
      user={(placement) => (
        <UserMenu
          me={me}
          managedAccountId={accountId && (role === "owner" || role === "admin") ? accountId : null}
          ownedAccountId={ownedAccountId}
          onSignOut={() => void leave()}
          {...(workspaceId && !onboarding && menu.groups.length > 0 ? { onCustomizeMenu: () => setCustomizing(true) } : {})}
          compact={placement === "corner"}
        />
      )}
    >
      {/* On an edge-to-edge page the banners keep the shell's side padding. */}
      <div className={flush ? "px-6 pt-4 empty:hidden lg:px-8" : "contents"}>
        <AccountBanners me={me} />
        {/* A gift is told once, to those who manage the account, and not over a suspension. */}
        {accountId && !suspension && (role === "owner" || role === "admin") && (
          <GiftNotice key={accountId} accountId={accountId} />
        )}
        {/* Where the account goes live on social, the marketing notice says what a plan unlocks there instead. */}
        {current && shellSaysGoLive(pathname) && <MarketingBanner account={current} />}
        {lockedWorkspace && <LockedBanner workspace={lockedWorkspace} role={role ?? null} />}
      </div>
      {/* What happens while the person is elsewhere is told here, on every page: the team's work as it moves. */}
      <Toaster dir={locale === "ar" ? "rtl" : "ltr"} closeLabel={t("nav.notices.close")} regionLabel={t("nav.notices")} />
      {workspaceId && teamOpen && !onboarding && !suspension && <TaskToasts key={workspaceId} workspaceId={workspaceId} account={current} />}
      {workspaceId && teamOpen && sitesOpen && !onboarding && !suspension && <DraftToasts key={`drafts:${workspaceId}`} workspaceId={workspaceId} />}
      {/* A custom design's requests are the owner's and admins' to read. */}
      {workspaceId && sitesOpen && !onboarding && !suspension && (role === "owner" || role === "admin") && <DesignToasts key={`designs:${workspaceId}`} workspaceId={workspaceId} />}
      <MenuSettingsDialog open={customizing} onOpenChange={setCustomizing} groups={menu.groups} isHidden={hiding.isHidden} setHidden={hiding.setHidden} />
      {suspension && accountId ? (
        <AccountSuspended suspension={suspension} accountId={accountId} owner={role === "owner"} />
      ) : (
        <Outlet />
      )}
    </Shell>
  );
}

/** One page's link in the side menu. */
function PageLink({ page, workspaceId, current }: { page: WorkspacePage; workspaceId: string; current: boolean }) {
  const { t } = useT();
  return (
    <Link
      to={page.to as "/w/$workspaceId"}
      params={{ workspaceId }}
      {...(page.search ? { search: page.search as never } : {})}
      // Marked by the menu's own rule (currentPageId), not the router's, which also marks every page above it
      // and sets aria-current over ours: held to the exact address, it can only agree with the menu.
      activeProps={{}}
      activeOptions={{ exact: true }}
      aria-current={current ? "page" : undefined}
      className={current ? `${sideNavLinkClassName} active` : sideNavLinkClassName}
    >
      <page.icon aria-hidden />
      {/* The side bar is wide enough for every name; one longer still is cut rather than widening the menu. */}
      <span className="min-w-0 truncate">{t(page.label)}</span>
      {page.soon && (
        <Badge variant="off" className="ms-auto shrink-0 px-1.5 text-[11px]">
          {t("nav.soon")}
        </Badge>
      )}
      {page.id === "tasks" && <TasksBadge workspaceId={workspaceId} />}
      {page.id === "orders" && <OrdersBadge workspaceId={workspaceId} />}
      {page.id === "messages" && <MessagesBadge workspaceId={workspaceId} />}
    </Link>
  );
}

/** The session check could not reach the API. */
function ApiUnreachable() {
  const { t } = useT();
  const router = useRouter();
  return (
    <FullPageError
      message={t("error.service_unavailable")}
      onRetry={() => void router.invalidate()}
    />
  );
}

/**
 * Every page that needs a signed-in user. Signed out, it sends you to /sign-in and back here after.
 * The API still checks every call; this only decides what to show.
 */
export const signedInRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "signed-in",
  beforeLoad: async ({ location }) => {
    const me = await queryClient.ensureQueryData(meQuery);
    if (!me)
      throw redirect({ to: "/sign-in", search: { redirect: location.href, notice: undefined } });
    // A new account is set up first: its workspaces' pages lead to the next step (onboarding.md).
    const held = onboardingHold(me, location.pathname);
    if (held) throw redirect({ to: "/w/$workspaceId/onboarding", params: { workspaceId: held }, search: { step: undefined } });
    return { me };
  },
  component: AppShell,
  errorComponent: ApiUnreachable,
});

/** The signed-in user, kept current: saved changes land in the query cache, not the route context. */
export function useMe(): Me {
  const { me } = signedInRoute.useRouteContext();
  return useQuery(meQuery).data ?? me;
}
