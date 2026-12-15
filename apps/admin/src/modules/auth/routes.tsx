/**
 * The admin's signed-out pages: `/login` and first-time setup at `/setup` (staff-login.md,
 * first-time-setup.md).
 */
import { createRoute, redirect, useRouter } from "@tanstack/react-router";
import { queryClient } from "@/lib/api";
import { safeRedirect, sessionQuery } from "@/lib/session";
import { rootRoute } from "@/root-route";
import { SetupPage } from "./features/setup/setup.page";
import { SignInPage } from "./features/sign-in/sign-in.page";
import { fetchSetupStatus, setupPending } from "./shared/setup-query";

function SignInRoute() {
  const router = useRouter();
  const { redirect: back } = signInRoute.useSearch();
  return <SignInPage onSignedIn={() => router.history.replace(safeRedirect(back))} />;
}

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  beforeLoad: async ({ search }) => {
    // Already signed in: go on. If the API cannot answer, show the form; signing in will say why.
    const staff = await queryClient.ensureQueryData(sessionQuery).catch(() => null);
    if (staff) throw redirect({ href: safeRedirect(search.redirect) });
    // No staff account yet: nobody can sign in, so set up the first admin instead.
    // Once this browser knows setup is done, it does not ask again.
    if (await setupPending()) throw redirect({ to: "/setup" });
  },
  component: SignInRoute,
});

function SetupRoute() {
  const router = useRouter();
  const { setup } = setupRoute.useRouteContext();
  return <SetupPage status={setup} onDone={() => router.history.replace("/")} />;
}

/**
 * First-time setup (docs/features/first-time-setup.md). Always asks the API, so a reset
 * database reopens setup even in a browser that stored "done". Once done, it sends you to sign-in.
 */
const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/setup",
  beforeLoad: async () => {
    const setup = await fetchSetupStatus();
    if (!setup || setup.status === "done") throw redirect({ to: "/login" });
    return { setup };
  },
  component: SetupRoute,
});

export const authRoutes = [signInRoute, setupRoute] as const;
