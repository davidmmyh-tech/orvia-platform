import { LogoMark } from "@orvia/brand";
import type { ReactNode } from "react";
import { LanguageSwitch } from "./language-switch";

/** Class for nav links: muted, and full color on the active page (the router adds `.active`). */
export const navLinkClassName = "text-muted-foreground [&.active]:text-foreground";

/** Class for the home link that wraps BrandMark. */
export const brandLinkClassName = "flex items-center gap-2 font-semibold";

/** The logo and the app's name, for inside the app's home link. */
export function BrandMark({ name }: { name: string }) {
  return (
    <>
      <LogoMark className="size-6 text-brand" title={name} />
      <span>{name}</span>
    </>
  );
}

/**
 * The signed-in layout of the dashboard and admin: header with brand, nav and actions, then the page.
 * Links come from the app (its router), so this stays router-free.
 */
export function AppShell({
  brand,
  nav,
  actions,
  children,
}: {
  brand: ReactNode;
  nav?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          {brand}
          {nav && <nav className="flex gap-4 text-sm">{nav}</nav>}
          <div className="ms-auto flex items-center gap-2">
            {actions}
            <LanguageSwitch />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
