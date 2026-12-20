"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Moon, Sun } from "lucide-react";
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
  /** Whether to offer the other language: by the visitor's country (lib/region.ts). */
  languageSwitch: boolean;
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

export function SiteHeader({ copy, locale, dashboard, languageSwitch }: SiteHeaderProps) {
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

  /** Remember the choice, so the next visit opens in this language. */
  function rememberLocale() {
    const oneYear = 60 * 60 * 24 * 365;
    document.cookie = `${LOCALE_COOKIE}=${other}; path=/; max-age=${oneYear}; SameSite=Lax`;
  }

  const themeLabel = dark ? copy.themeSwitch.toLight : copy.themeSwitch.toDark;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-5">
        <Link
          href={localizeHref("/", locale)}
          className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-foreground no-underline"
        >
          <LogoTile size={34} decorative />
          {copy.siteName}
        </Link>

        <nav className="flex flex-wrap gap-7 text-[15px] font-medium text-muted-foreground">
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
          {languageSwitch && (
            <Button asChild variant="outline" className="px-3.5">
              <Link href={alternateHref} hrefLang={other} lang={other} onClick={rememberLocale}>
                {copy.languageSwitch}
              </Link>
            </Button>
          )}
          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
          >
            {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Button>
          {dashboard && (
            <Button asChild variant="ghost" className="text-[15px]">
              <a href={dashboard.signIn}>{copy.signIn}</a>
            </Button>
          )}
          <Button asChild className="text-[15px]">
            {dashboard ? (
              <a href={dashboard.signUp}>{copy.cta}</a>
            ) : (
              <Link href={localizeHref("#start", locale)}>{copy.cta}</Link>
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
