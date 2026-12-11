import { AppShell as Shell, BrandMark, brandLinkClassName, navLinkClassName } from "@orvia/ui/app/app-shell";
import { FullPageError } from "@orvia/ui/app/full-page-error";
import { Button } from "@orvia/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { createRootRoute, createRoute, Link, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { queryClient } from "./lib/api";
import { useT } from "./lib/i18n";
import { type Me, meQuery, signOut } from "./lib/session";

/** The root renders pages only. Signed-in pages sit under signedInRoute; sign-in and sign-up under the root. */
export const rootRoute = createRootRoute({ component: Outlet });

function AppShell() {
  const { t, setLocale } = useT();
  const router = useRouter();
  const me = useMe();

  // The dashboard opens in the language saved on the profile.
  useEffect(() => {
    setLocale(me.user.locale);
  }, [me.user.id, me.user.locale, setLocale]);

  return (
    <Shell
      brand={
        <Link to="/" className={brandLinkClassName}>
          <BrandMark name={t("app.name")} />
        </Link>
      }
      nav={
        <>
          <Link to="/approvals" className={navLinkClassName}>
            {t("nav.approvals")}
          </Link>
          <Link to="/settings/profile" className={navLinkClassName}>
            {t("nav.profile")}
          </Link>
        </>
      }
      actions={
        <>
          <span className="hidden truncate text-sm text-muted-foreground sm:inline">{me.user.name}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await signOut();
              await router.navigate({ to: "/sign-in", search: { redirect: undefined, notice: undefined } });
            }}
          >
            {t("nav.signOut")}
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
  return <FullPageError message={t("error.service_unavailable")} onRetry={() => void router.invalidate()} />;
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
    if (!me) throw redirect({ to: "/sign-in", search: { redirect: location.href, notice: undefined } });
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
