import { Link, Outlet } from "@tanstack/react-router";

const tabClassName =
  "-mb-px inline-flex min-h-11 items-center border-b-2 border-transparent px-0.5 text-[15px] font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary [&.active]:border-primary [&.active]:text-foreground";

/** The monitoring pages' title and sections (the sheet's tabs, as links: each section has its address). */
export function MonitoringLayout() {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Server monitoring</h1>
        <p className="text-sm text-muted-foreground">This API server, its host and its database. Live: updates every 5 seconds.</p>
      </div>
      <nav aria-label="Monitoring sections" className="flex gap-6 border-b border-border">
        <Link to="/monitoring" activeOptions={{ exact: true }} className={tabClassName}>
          Overview
        </Link>
        <Link to="/monitoring/logs" className={tabClassName}>
          Logs
        </Link>
        <Link to="/monitoring/outbox" className={tabClassName}>
          Outbox
        </Link>
      </nav>
      <Outlet />
    </section>
  );
}
