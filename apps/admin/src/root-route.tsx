import {
  AppShell as Shell,
  BrandMark,
  brandLinkClassName,
  navLinkClassName,
} from "@orvia/ui/app/app-shell";
import { FullPageError } from "@orvia/ui/app/full-page-error";
import { Button } from "@orvia/ui/ui/button";
import {
  createRootRoute,
  createRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { queryClient } from "./lib/api";
import { useT } from "./lib/i18n";
import { sessionQuery, signOut } from "./lib/session";

/** The root renders pages only. Signed-in pages sit under signedInRoute, sign-in under the root. */
export const rootRoute = createRootRoute({ component: Outlet });

function AppShell() {
  const { t } = useT();
  const router = useRouter();
  const { staff } = signedInRoute.useRouteContext();

  return (
    <Shell
      brand={
        <Link to="/" className={brandLinkClassName}>
          <BrandMark name={t("app.name")} />
        </Link>
      }
      nav={
        <>
          <Link to="/monitoring" className={navLinkClassName}>
            {t("nav.monitoring")}
          </Link>
          {staff.role === "admin" && (
            <Link to="/staff" className={navLinkClassName}>
              {t("nav.staff")}
            </Link>
          )}
        </>
      }
      actions={
        <>
          <span className="text-sm text-muted-foreground">{staff.displayName}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await signOut();
              await router.navigate({ to: "/login", search: { redirect: undefined } });
            }}
          >
            {t("auth.signOut")}
          </Button>
        </>
      }
    >
      <Outlet />
    </Shell>
  );
}

/** The session check could not reach the API. */
function ApiUnreachable() {
  const { t } = useT();
  const router = useRouter();
  return (
    <FullPageError
      message={t("monitoring.apiHealth.unreachable")}
      onRetry={() => void router.invalidate()}
    />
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
    return { staff };
  },
  component: AppShell,
  errorComponent: ApiUnreachable,
});
