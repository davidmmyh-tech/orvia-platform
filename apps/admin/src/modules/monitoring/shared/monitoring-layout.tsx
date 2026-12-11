import { Link, Outlet } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";

const tabClassName =
  "-mb-px inline-flex min-h-11 items-center border-b-2 border-transparent px-0.5 text-[15px] font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary [&.active]:border-primary [&.active]:text-foreground";

/** The monitoring pages' title and sections (the sheet's tabs, as links: each section has its address). */
export function MonitoringLayout() {
  const { t } = useT();
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{t("monitoring.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("monitoring.subtitle")}</p>
      </div>
      <nav aria-label={t("monitoring.nav.label")} className="flex gap-6 border-b border-border">
        <Link to="/monitoring" activeOptions={{ exact: true }} className={tabClassName}>
          {t("monitoring.nav.overview")}
        </Link>
        <Link to="/monitoring/logs" className={tabClassName}>
          {t("monitoring.nav.logs")}
        </Link>
      </nav>
      <Outlet />
    </section>
  );
}
