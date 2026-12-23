import {
  AppShell as Shell,
  BrandMark,
  brandLinkClassName,
  sideNavLinkClassName,
} from "@orvistra/ui/app/app-shell";
import { FullPageError } from "@orvistra/ui/app/full-page-error";
import { ThemeSwitch } from "@orvistra/ui/app/theme-switch";
import { Button } from "@orvistra/ui/ui/button";
import {
  createRootRoute,
  createRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { queryClient } from "./lib/api";
import { sessionQuery, signOut } from "./lib/session";
import { AlertBanner } from "./modules/alerts";
import { pagesFor } from "./lib/admin-pages";
import { useLiveConnection } from "./lib/realtime";
import { AdminSearch } from "./lib/admin-search";

/** The root renders pages only. Signed-in pages sit under signedInRoute, sign-in under the root. */
export const rootRoute = createRootRoute({ component: Outlet });

function AppShell() {
  const router = useRouter();
  const { staff } = signedInRoute.useRouteContext();
  // Support's inbox hears new lines at once (support-chat.md); editors answer no one.
  useLiveConnection(staff.role !== "editor");
  const leave = async () => {
    await signOut();
    await router.navigate({ to: "/login", search: { redirect: undefined } });
  };

  return (
    <Shell
      layout="side"
      navLabel="Admin sections"
      brand={
        <Link to="/" className={brandLinkClassName} aria-label="Orvistra Admin">
          <BrandMark name="Orvistra" subtitle="Super admin" />
        </Link>
      }
      topBar={
        <div className="ms-auto">
          <AdminSearch role={staff.role} staffId={staff.id} onSignOut={() => void leave()} />
        </div>
      }
      nav={
        <>
          {/* From the one list the command search reads too (lib/admin-pages.ts). */}
          {pagesFor(staff.role).map((page) => (
            <Link key={page.id} to={page.to as "/cms"} {...(page.search ? { search: page.search as never } : {})} className={sideNavLinkClassName}>
              <page.icon aria-hidden />
              {page.label}
            </Link>
          ))}
        </>
      }
      actions={
        <>
          <span className="truncate text-sm text-muted-foreground">{staff.displayName}</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => void leave()}
            >
              Sign out
            </Button>
            <ThemeSwitch />
          </div>
        </>
      }
    >
      {staff.role === "admin" && <AlertBanner />}
      <Outlet />
    </Shell>
  );
}

/** The session check could not reach the API. */
function ApiUnreachable() {
  const router = useRouter();
  return (
    <FullPageError message="The API cannot be reached" onRetry={() => void router.invalidate()} />
  );
}

/**
 * Every page except sign-in. Signed out, it sends you to /login and back here after.
 * The API still checks every call; this only decides what to show.
 */
export const signedInRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "signed-in",
  beforeLoad: async ({ location }) => {
    const staff = await queryClient.ensureQueryData(sessionQuery);
    if (!staff) throw redirect({ href: `/login?redirect=${encodeURIComponent(location.href)}` });
    // Support staff open the support pages only (support-chat.md); every other page sends them there.
    if (staff.role === "support" && !/^\/support(\/|$)/.test(location.pathname)) throw redirect({ to: "/support", search: { filter: undefined } });
    return { staff };
  },
  component: AppShell,
  errorComponent: ApiUnreachable,
});
