import {
  AppShell as Shell,
  BrandMark,
  brandLinkClassName,
  navLinkClassName,
} from "@orvia/ui/app/app-shell";
import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { useT } from "./lib/i18n";

function AppShell() {
  const { t } = useT();
  return (
    <Shell
      brand={
        <Link to="/" className={brandLinkClassName}>
          <BrandMark name={t("app.name")} />
        </Link>
      }
      nav={
        <Link to="/approvals" className={navLinkClassName}>
          {t("nav.approvals")}
        </Link>
      }
    >
      <Outlet />
    </Shell>
  );
}

/** Modules attach their routes to this root (see router.tsx). */
export const rootRoute = createRootRoute({ component: AppShell });
