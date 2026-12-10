import { LogoMark } from "@orvia/brand";
import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { useT } from "./lib/i18n";
import { LanguageSwitch } from "./lib/language-switch";

function AppShell() {
  const { t } = useT();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <LogoMark className="size-6 text-brand" title={t("app.name")} />
            <span>{t("app.name")}</span>
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link to="/monitoring" className="text-muted-foreground [&.active]:text-foreground">
              {t("nav.monitoring")}
            </Link>
          </nav>
          <div className="ms-auto">
            <LanguageSwitch />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}

/** Modules attach their routes to this root (see router.tsx). */
export const rootRoute = createRootRoute({ component: AppShell });
