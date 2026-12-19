import {
  AppShell as Shell,
  BrandMark,
  brandLinkClassName,
  sideNavLinkClassName,
} from "@orvistra/ui/app/app-shell";
import {
  Activity,
  Building2,
  CalendarClock,
  HardDrive,
  CreditCard,
  FileText,
  KeyRound,
  MailX,
  Package,
  ToggleRight,
  Sparkles,
  Flag,
  Store,
  Undo2,
  UserCheck,
  Users,
} from "lucide-react";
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

/** The root renders pages only. Signed-in pages sit under signedInRoute, sign-in under the root. */
export const rootRoute = createRootRoute({ component: Outlet });

function AppShell() {
  const router = useRouter();
  const { staff } = signedInRoute.useRouteContext();

  return (
    <Shell
      layout="side"
      navLabel="Admin sections"
      brand={
        <Link to="/" className={brandLinkClassName} aria-label="Orvistra Admin">
          <BrandMark name="Orvistra" subtitle="Super admin" />
        </Link>
      }
      nav={
        <>
          <Link to="/cms" className={sideNavLinkClassName}>
            <FileText aria-hidden />
            Content
          </Link>
          {staff.role === "admin" && (
            <Link to="/monitoring" className={sideNavLinkClassName}>
              <Activity aria-hidden />
              Monitoring
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/staff" className={sideNavLinkClassName}>
              <Users aria-hidden />
              Staff
            </Link>
          )}
          {staff.role === "admin" && (
            <Link
              to="/users/pending"
              search={{ email: undefined }}
              className={sideNavLinkClassName}
            >
              <UserCheck aria-hidden />
              Sign-ups
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/accounts" search={{ q: undefined }} className={sideNavLinkClassName}>
              <Building2 aria-hidden />
              Accounts
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/stores" search={{ filter: undefined, q: undefined }} className={sideNavLinkClassName}>
              <Store aria-hidden />
              Stores
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/store-reports" search={{ status: undefined }} className={sideNavLinkClassName}>
              <Flag aria-hidden />
              Store reports
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/packages" className={sideNavLinkClassName}>
              <Package aria-hidden />
              Packages
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/ai" className={sideNavLinkClassName}>
              <Sparkles aria-hidden />
              AI
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/billing/payments" search={{}} className={sideNavLinkClassName}>
              <CreditCard aria-hidden />
              Payments
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/billing/refunds" className={sideNavLinkClassName}>
              <Undo2 aria-hidden />
              Refunds
            </Link>
          )}
          <Link to="/recovery" search={{ status: undefined }} className={sideNavLinkClassName}>
            <KeyRound aria-hidden />
            Recovery
          </Link>
          {staff.role === "admin" && (
            <Link
              to="/emails/suppressions"
              search={{ email: undefined }}
              className={sideNavLinkClassName}
            >
              <MailX aria-hidden />
              Suppressions
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/flags" className={sideNavLinkClassName}>
              <ToggleRight aria-hidden />
              Feature flags
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/storage" className={sideNavLinkClassName}>
              <HardDrive aria-hidden />
              File storage
            </Link>
          )}
          {staff.role === "admin" && (
            <Link to="/retention" className={sideNavLinkClassName}>
              <CalendarClock aria-hidden />
              Data retention
            </Link>
          )}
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
              onClick={async () => {
                await signOut();
                await router.navigate({ to: "/login", search: { redirect: undefined } });
              }}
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
    return { staff };
  },
  component: AppShell,
  errorComponent: ApiUnreachable,
});
