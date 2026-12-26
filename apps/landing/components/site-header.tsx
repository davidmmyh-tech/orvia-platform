"use client";

import Link from "next/link";
import { type MouseEvent, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Menu, Moon, Sun, X } from "lucide-react";
import { LogoTile } from "@orvistra/brand";
import { Button } from "@orvistra/ui/ui/button";
import {
  localizeHref,
  LOCALE_COOKIE,
  pathFor,


  type Locale,
} from "@orvistra/content";
import type { DashboardLinks } from "@/lib/dashboard";
import type { LandingCopy } from "@/copy";

type SiteHeaderProps = {
  copy: LandingCopy;
  locale: Locale;
  /** Sign-in and sign-up in the dashboard; null when it has no address (see dashboardLinks). */
  dashboard: DashboardLinks | null;
};

const THEME_KEY = "orvistra-theme";
const THEME_EVENT = "orvistra-theme-change";

function subscribeTheme(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readTheme() {
  return localStorage.getItem(THEME_KEY) === "dark";
}

export function SiteHeader({ copy, locale, dashboard }: SiteHeaderProps) {
  const other: Locale = locale === "en" ? "ar" : "en";
  const pathname = usePathname();
  // Same page in the other language: strip the /ar prefix to get the slug.
  const slug = pathname.replace(/^\/ar(?=\/|$)/, "").replace(/^\/+|\/+$/g, "");
  const alternateHref = pathFor(other, slug);

  // Saved theme, read from localStorage in the browser (light during the static build).
  const dark = useSyncExternalStore(subscribeTheme, readTheme, () => false);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);

  function toggleTheme() {
    localStorage.setItem(THEME_KEY, dark ? "light" : "dark");
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  /** Remember the choice: it wins over the browser's language from then on (proxy.ts). */
  function rememberLocale(event: MouseEvent<HTMLAnchorElement>) {
    const oneYear = 60 * 60 * 24 * 365;
    document.cookie = `${LOCALE_COOKIE}=${other}; path=/; max-age=${oneYear}; SameSite=Lax`;
    // What the address says (the plan being customised) is the same in the other language.
    if (!window.location.search || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    window.location.assign(alternateHref + window.location.search);
  }

  const themeLabel = dark ? copy.themeSwitch.toLight : copy.themeSwitch.toDark;

  // The menu of a narrow screen: the links and the way in, under the bar. Remembers the page it
  // was opened on, so moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const menuOpen = openOn === pathname;
  const closeMenu = () => setOpenOn(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenOn(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);
  const menuLabel = menuOpen ? copy.menu.close : copy.menu.open;
  const startLink = dashboard ? (
    <a href={dashboard.signUp}>{copy.cta}</a>
  ) : (
    <Link href={localizeHref("#start", locale)} onClick={closeMenu}>
      {copy.cta}
    </Link>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:gap-6 lg:py-4">
        <Link
          href={localizeHref("/", locale)}
          className="flex shrink-0 items-center gap-2.5 font-display text-xl font-bold tracking-tight text-foreground no-underline"
        >
          <LogoTile size={34} decorative />
          {copy.siteName}
        </Link>

        <nav className="hidden gap-7 text-[15px] font-medium whitespace-nowrap text-muted-foreground lg:flex">
          {copy.nav.map((item) => (
            <Link
              key={item.href}
              href={localizeHref(item.href, locale)}
              className="no-underline hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" className="px-3.5">
            {/* Not prefetched: the choice is saved on click, and the proxy reads it then. */}
            <Link href={alternateHref} hrefLang={other} lang={other} prefetch={false} onClick={rememberLocale}>
              {copy.languageSwitch}
            </Link>
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="hidden sm:inline-flex"
            onClick={toggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
          >
            {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Button>
          {dashboard && (
            <Button asChild variant="ghost" className="hidden text-[15px] lg:inline-flex">
              <a href={dashboard.signIn}>{copy.signIn}</a>
            </Button>
          )}
          <Button asChild className="hidden text-[15px] sm:inline-flex">
            {startLink}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpenOn(menuOpen ? null : pathname)}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            aria-label={menuLabel}
            title={menuLabel}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {menuOpen && (
        <div id="site-menu" className="border-t border-border lg:hidden">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-4 sm:px-6">
            <nav className="flex flex-col text-base font-medium">
              {copy.nav.map((item) => (
                <Link
                  key={item.href}
                  href={localizeHref(item.href, locale)}
                  onClick={closeMenu}
                  className="rounded-md px-2 py-3 text-foreground no-underline hover:bg-muted"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="flex flex-col gap-2 sm:flex-row">
              {/* On the narrowest screens the bar has no room for it. */}
              <Button variant="outline" className="h-11 justify-start gap-2.5 text-[15px] sm:hidden" onClick={toggleTheme}>
                {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
                {themeLabel}
              </Button>
              {dashboard && (
                <Button asChild variant="outline" className="h-11 text-[15px] sm:flex-1">
                  <a href={dashboard.signIn}>{copy.signIn}</a>
                </Button>
              )}
              <Button asChild className="h-11 text-[15px] sm:flex-1">
                {startLink}
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
