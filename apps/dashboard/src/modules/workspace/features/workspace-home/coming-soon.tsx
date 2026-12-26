import { Badge } from "@orvistra/ui/ui/badge";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { HomeSection } from "@/lib/home/home-parts";
import { type NavContext, pagesFor } from "@/lib/nav/workspace-pages";

/**
 * What is coming, on the Dashboard (workspace-home.md): each page the side menu marks "Soon", in a
 * line, leading to the page that says more. Read from the menu's own list and rules (`nav`), so a page that becomes
 * real leaves both at once. No date is promised.
 */
export function ComingSoon({ workspaceId, nav }: { workspaceId: string; nav: NavContext }) {
  const { t } = useT();
  const pages = pagesFor(nav).flatMap((page) => (page.soon ? [{ ...page, about: page.soon.about }] : []));
  if (pages.length === 0) return null;
  return (
    <HomeSection title={t("home.comingSoon.title")}>
      <ul className="grid gap-4 md:grid-cols-2">
        {pages.map((page) => (
          <li key={page.id}>
            <Link
              to={page.to as "/w/$workspaceId"}
              params={{ workspaceId }}
              className="flex h-full items-start gap-3 rounded-2xl border border-border bg-card p-5 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <page.icon aria-hidden className="mt-0.5 size-[18px] shrink-0 text-brand-text" />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-center justify-between gap-3">
                  <span className="font-medium">{t(page.label)}</span>
                  <Badge variant="off">{t("nav.soon")}</Badge>
                </span>
                <span className="block text-sm text-muted-foreground">{t(page.about)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}
