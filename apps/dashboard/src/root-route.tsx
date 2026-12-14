import {
  AppShell as Shell,
  BrandMark,
  brandLinkClassName,
  sideNavLinkClassName,
} from "@orvia/ui/app/app-shell";
import { FullPageError } from "@orvia/ui/app/full-page-error";
import { ThemeSwitch } from "@orvia/ui/app/theme-switch";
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
import { House, Inbox, MessagesSquare, Store } from "lucide-react";
import { useEffect } from "react";
import { AccountBanners, AccountSuspended, openWhileSuspended } from "./lib/account-status";
import { CreditsIndicator } from "./lib/credits-indicator";
import { useFlag } from "./lib/flags";
import { queryClient } from "./lib/api";
import { currentAccountId, currentWorkspaceId } from "./lib/current-account";
import { useT } from "./lib/i18n";
import { homeWorkspace, type Me, meQuery, signOut } from "./lib/session";
import { PlanBanner } from "./lib/plan-banner";
import { isWorkPage, PlanEnded } from "./lib/plan-ended";
import { UserMenu } from "./lib/user-menu";
import { WorkspaceMenu } from "./lib/workspace-menu";

/** The root renders pages only. Signed-in pages sit under signedInRoute; sign-in and sign-up under the root. */
export const rootRoute = createRootRoute({ component: Outlet });

/**
 * The signed-in layout (design/UserDashboard.dc.html): a top bar with the workspace being worked
 * in, the account's AI credits left and the light/dark switch, a side bar with the work (home, chat, approvals), and the person's menu at its foot, which also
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
  const suspension =
    current?.suspension && !openWhileSuspended(pathname) ? current.suspension : null;
  const ownedAccountId = me.accounts.find((a) => a.role === "owner")?.id ?? null;
  // Preparing the workspace (workspace-brief.md): its link goes with its flag.
  const briefOpen = useFlag("workspace_brief");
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
            {current && <CreditsIndicator account={current} />}
            <ThemeSwitch />
          </div>
        </>
      }
      nav={
        <>
          {workspaceId && (
            <Link to="/w/$workspaceId" params={{ workspaceId }} className={sideNavLinkClassName}>
              <House aria-hidden />
              {t("nav.home")}
            </Link>
          )}
          {workspaceId && (
            <Link
              to="/w/$workspaceId/chat"
              params={{ workspaceId }}
              search={{}}
              className={sideNavLinkClassName}
            >
              <MessagesSquare aria-hidden />
              {t("nav.chat")}
            </Link>
          )}
          {workspaceId && briefOpen && (
            <Link to="/w/$workspaceId/brief" params={{ workspaceId }} className={sideNavLinkClassName}>
              <Store aria-hidden />
              {t("nav.brief")}
            </Link>
          )}
          <Link to="/approvals" className={sideNavLinkClassName}>
            <Inbox aria-hidden />
            {t("nav.approvals")}
          </Link>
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
      <AccountBanners me={me} />
      {current &&
        (current.plan === "none" && !current.deletionScheduledFor && isWorkPage(pathname) ? (
          <PlanEnded account={current} />
        ) : (
          <PlanBanner account={current} />
        ))}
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
