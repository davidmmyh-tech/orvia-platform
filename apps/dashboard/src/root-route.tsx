import {
  AppShell as Shell,
  BrandMark,
  brandLinkClassName,
  sideNavLinkClassName,
} from "@orvistra/ui/app/app-shell";
import { FullPageError } from "@orvistra/ui/app/full-page-error";
import { ThemeSwitch } from "@orvistra/ui/app/theme-switch";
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
import { BarChart3, CalendarDays, Coins, Contact, Files, Globe, House, ListChecks, Megaphone, MessagesSquare, Package, Palette, Percent, Receipt, Share2, Store, TrendingUp, Users } from "lucide-react";
import { useEffect } from "react";
import { AccountBanners, AccountSuspended, openWhileSuspended } from "./lib/account-status";
import { CreditsIndicator } from "./lib/credits-indicator";
import { GiftNotice } from "./lib/gift-notice";
import { StorageIndicator } from "./lib/storage-indicator";
import { useFlag } from "./lib/flags";
import { queryClient } from "./lib/api";
import { currentAccountId, currentWorkspaceId } from "./lib/current-account";
import { useT } from "./lib/i18n";
import { homeWorkspace, type Me, meQuery, signOut } from "./lib/session";
import { LockedBanner } from "./lib/locked-banner";
import { isGoLivePage, MarketingBanner } from "./lib/marketing-banner";
import { PlanStatus } from "./lib/plan-banner";
import { UserMenu } from "./lib/user-menu";
import { WorkspaceMenu } from "./lib/workspace-menu";
import { OrdersBadge } from "./modules/catalog";

/** The root renders pages only. Signed-in pages sit under signedInRoute; sign-in and sign-up under the root. */
export const rootRoute = createRootRoute({ component: Outlet });

/**
 * The signed-in layout (design/UserDashboard.dc.html): a top bar with the workspace being worked
 * in, the account's AI credits left and the light/dark switch, a side bar with the work (home, campaigns, the team, the calendar), and the person's menu at its foot, which also
 * holds managing the account: Members and Workspaces for the owner and admins of the workspace's
 * account, its settings for its owner.
 */
function AppShell() {
  const { t, setLocale } = useT();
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
  // Preparing the workspace (workspace-brief.md): its link goes with its flag.
  const briefOpen = useFlag("workspace_brief");
  const teamOpen = useFlag("agents");
  const publishingOpen = useFlag("social_publishing");
  // The brand, the files and the storage bar (brand-assets.md) go with their flag too.
  const brandOpen = useFlag("brand_assets");
  const sitesOpen = useFlag("sites");
  // A campaign's page is a workspace of its own: its chat fills the space beside the side bar, edge to edge.
  // So is the team room, and the chat with the Team lead: its list beside the open chat.
  // And a site's editors: its settings beside the store's own page, and a custom page on its canvas.
  const flush = /^\/w\/[^/]+\/(chat|campaigns\/[^/]+|team|website\/editor|website\/pages\/[^/]+)\/?$/.test(pathname) && !suspension;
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
            {current && workspaceId && brandOpen && (
              <StorageIndicator account={current} workspaceId={workspaceId} />
            )}
            {/* The account's state: a chip, not a banner over every page (owner, 2026-12-21). On the go-live pages the marketing notice says it instead. */}
            {current && !(isGoLivePage(pathname) && !current.usage.includesMarketing) && <PlanStatus account={current} />}
            {current && <CreditsIndicator account={current} />}
            <ThemeSwitch />
          </div>
        </>
      }
      nav={
        <>
          {workspaceId && (
            // Home is the start of every workspace page's path: it is current only on the page itself.
            <Link
              to="/w/$workspaceId"
              params={{ workspaceId }}
              activeOptions={{ exact: true }}
              className={sideNavLinkClassName}
            >
              <House aria-hidden />
              {t("nav.home")}
            </Link>
          )}
          {workspaceId && (
            <Link to="/w/$workspaceId/chat" params={{ workspaceId }} className={sideNavLinkClassName}>
              <MessagesSquare aria-hidden />
              {t("nav.chat")}
            </Link>
          )}
          {workspaceId && (
            <Link
              to="/w/$workspaceId/campaigns"
              params={{ workspaceId }}
              className={sideNavLinkClassName}
            >
              <Megaphone aria-hidden />
              {t("nav.campaigns")}
            </Link>
          )}
          {workspaceId && teamOpen && (
            <Link
              to="/w/$workspaceId/team"
              params={{ workspaceId }}
              className={sideNavLinkClassName}
            >
              <Users aria-hidden />
              {t("nav.team")}
            </Link>
          )}
          {workspaceId && teamOpen && (
            <Link to="/w/$workspaceId/team/tasks" params={{ workspaceId }} className={sideNavLinkClassName}>
              <ListChecks aria-hidden />
              {t("nav.tasks")}
            </Link>
          )}
          {workspaceId && teamOpen && (
            <Link to="/w/$workspaceId/calendar" params={{ workspaceId }} className={sideNavLinkClassName}>
              <CalendarDays aria-hidden />
              {t("nav.calendar")}
            </Link>
          )}
          {workspaceId && teamOpen && publishingOpen && (
            <Link to="/w/$workspaceId/channels" params={{ workspaceId }} className={sideNavLinkClassName}>
              <Share2 aria-hidden />
              {t("nav.channels")}
            </Link>
          )}
          {workspaceId && teamOpen && publishingOpen && (
            <Link to="/w/$workspaceId/analytics" params={{ workspaceId }} search={{}} className={sideNavLinkClassName}>
              <BarChart3 aria-hidden />
              {t("nav.analytics")}
            </Link>
          )}
          {workspaceId && briefOpen && (
            <Link
              to="/w/$workspaceId/brief"
              params={{ workspaceId }}
              className={sideNavLinkClassName}
            >
              <Store aria-hidden />
              {t("nav.brief")}
            </Link>
          )}
          {workspaceId && brandOpen && (
            <Link
              to="/w/$workspaceId/brand"
              params={{ workspaceId }}
              className={sideNavLinkClassName}
            >
              <Palette aria-hidden />
              {t("nav.brand")}
            </Link>
          )}
          {workspaceId && sitesOpen && (
            <Link
              to="/w/$workspaceId/website"
              params={{ workspaceId }}
              className={sideNavLinkClassName}
            >
              <Globe aria-hidden />
              {t("nav.website")}
            </Link>
          )}
          {workspaceId && sitesOpen && (
            <Link
              to="/w/$workspaceId/products"
              params={{ workspaceId }}
              className={sideNavLinkClassName}
            >
              <Package aria-hidden />
              {t("nav.products")}
            </Link>
          )}
          {workspaceId && sitesOpen && (
            <Link to="/w/$workspaceId/orders" params={{ workspaceId }} className={sideNavLinkClassName}>
              <Receipt aria-hidden />
              {t("nav.orders")}
              <OrdersBadge workspaceId={workspaceId} />
            </Link>
          )}
          {workspaceId && sitesOpen && (
            <Link to="/w/$workspaceId/sales" params={{ workspaceId }} className={sideNavLinkClassName}>
              <TrendingUp aria-hidden />
              {t("nav.sales")}
            </Link>
          )}
          {workspaceId && sitesOpen && (role === "owner" || role === "admin") && (
            <Link to="/w/$workspaceId/revenue" params={{ workspaceId }} className={sideNavLinkClassName}>
              <Coins aria-hidden />
              {t("nav.revenue")}
            </Link>
          )}
          {workspaceId && sitesOpen && (
            <Link to="/w/$workspaceId/discounts" params={{ workspaceId }} className={sideNavLinkClassName}>
              <Percent aria-hidden />
              {t("nav.discounts")}
            </Link>
          )}
          {workspaceId && sitesOpen && (role === "owner" || role === "admin") && (
            <Link to="/w/$workspaceId/shoppers" params={{ workspaceId }} className={sideNavLinkClassName}>
              <Contact aria-hidden />
              {t("nav.shoppers")}
            </Link>
          )}
          {workspaceId && brandOpen && (
            <Link
              to="/w/$workspaceId/files"
              params={{ workspaceId }}
              className={sideNavLinkClassName}
            >
              <Files aria-hidden />
              {t("nav.files")}
            </Link>
          )}
        </>
      }
      user={(placement) => (
        <UserMenu
          me={me}
          managedAccountId={accountId && (role === "owner" || role === "admin") ? accountId : null}
          ownedAccountId={ownedAccountId}
          onSignOut={() => void leave()}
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
        {current && isGoLivePage(pathname) && <MarketingBanner account={current} />}
        {lockedWorkspace && <LockedBanner workspace={lockedWorkspace} role={role ?? null} />}
      </div>
      {suspension && accountId ? (
        <AccountSuspended suspension={suspension} accountId={accountId} owner={role === "owner"} />
      ) : (
        <Outlet />
      )}
    </Shell>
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
