import { LogoTile } from "@orvistra/brand";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useId } from "react";
import { LanguageSwitch } from "./language-switch";

/** Class for header nav links: muted, and full color on the active page (the router adds `.active`). */
export const navLinkClassName =
  "rounded-lg px-3 py-2 font-semibold text-muted-foreground hover:bg-subtle hover:text-foreground [&.active]:bg-subtle [&.active]:text-foreground";

/**
 * Class for side nav links (design/AdminDashboard.dc.html): 44px rows with an 18px icon,
 * muted, tinted blue on the active page. Put the icon first, then the label.
 */
export const sideNavLinkClassName =
  "flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary [&_svg]:size-[18px] [&_svg]:shrink-0 [&.active]:bg-nav-active [&.active]:text-nav-active-foreground";

const navHeadingClassName = "hidden min-h-8 items-center gap-2 rounded-lg px-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase lg:flex";

/**
 * A set of side nav links under a heading that opens and closes it, so a long menu reads as a few
 * short sets. The heading reads as the set's name, not as a page: a small label in
 * capitals under a dividing line, with no icon. Its links keep the menu's full width, so a name is
 * not cut. `hint` shows beside a closed heading (a count waiting inside). The app keeps whether
 * it is open; with no `onOpenChange` it is always open and its heading is plain text. When the side bar folds into a top bar (below 1024px) the links always run on in its
 * one row and the heading is not shown. Hand-built rather than shadcn's Collapsible, whose closed
 * content is `hidden` on every screen size and would take the links out of that row.
 */
export function SideNavGroup({ label, onOpenChange, open: chosenOpen = true, hint, children }: { label: string; open?: boolean; onOpenChange?: (open: boolean) => void; hint?: ReactNode; children: ReactNode }) {
  const id = useId();
  const open = !onOpenChange || chosenOpen;
  return (
    <div className="contents lg:mt-2 lg:flex lg:flex-col lg:gap-0.5 lg:border-t lg:border-border lg:pt-2">
      {onOpenChange ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => onOpenChange(!open)}
          className={`${navHeadingClassName} outline-none hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary`}
        >
          <span className="truncate">{label}</span>
          <span className="ms-auto flex items-center gap-2">
            {!open && hint}
            <ChevronDown aria-hidden className={`size-3.5 shrink-0 transition-transform motion-reduce:transition-none ${open ? "" : "-rotate-90 rtl:rotate-90"}`} />
          </span>
        </button>
      ) : (
        // The set below carries the name for a screen reader.
        <div aria-hidden className={navHeadingClassName}>
          <span className="truncate">{label}</span>
        </div>
      )}
      <div id={id} role="group" aria-label={label} className={open ? "contents lg:flex lg:flex-col lg:gap-0.5 lg:[&>a]:min-h-10" : "contents lg:hidden"}>
        {children}
      </div>
    </div>
  );
}

/** Class for the home link that wraps BrandMark. */
export const brandLinkClassName = "flex items-center gap-2.5 font-display text-lg font-bold";

/** The logo and the app's name, for inside the app's home link. A subtitle goes under the name. */
export function BrandMark({ name, subtitle }: { name: string; subtitle?: string }) {
  return (
    <>
      <LogoTile size={32} decorative />
      {subtitle ? (
        <span className="flex flex-col leading-tight">
          <span>{name}</span>
          <span className="font-sans text-xs font-semibold tracking-normal text-brand-text">{subtitle}</span>
        </span>
      ) : (
        <span>{name}</span>
      )}
    </>
  );
}

type ShellProps = {
  brand: ReactNode;
  /**
   * Side layout: a slim bar across the top of the page, beside the side bar, such as the
   * dashboard's workspace menu. Without it there is no top bar (admin).
   */
  topBar?: ReactNode;
  /**
   * Side layout: the signed-in person's menu (settings, language, sign out), at the foot of the
   * side bar ("foot"), and in the corner of the folded bar on small screens ("corner"). Replaces
   * `actions` and the language switch there.
   */
  user?: (placement: "corner" | "foot") => ReactNode;
  nav?: ReactNode;
  /** Label of the nav landmark (side layout). */
  navLabel?: string;
  actions?: ReactNode;
  children: ReactNode;
  /**
   * header: brand, nav and actions in a top bar (dashboard).
   * side: a 256px side bar with the nav as a column and the actions at its foot (admin and
   * dashboard, design/AdminDashboard.dc.html and UserDashboard.dc.html). Below 1024px the side bar
   * folds into a top bar.
   */
  layout?: "header" | "side";
  /**
   * Side layout: the page fills the space beside the side bar and under the top bar, edge to
   * edge, with no padding or width limit of the shell's: for a page that is a workspace of its
   * own (the chat) and lays out its own columns. The shell is then as tall as the screen and
   * `main` a column, so the page takes what is left (`flex-1 min-h-0`) and scrolls inside.
   */
  flush?: boolean;
  /** Side layout: the page alone, with no side bar and no top bar, for an editor that needs the whole screen and has its own way back. */
  alone?: boolean;
};

/**
 * The signed-in layout of the dashboard and admin.
 * Links come from the app (its router), so this stays router-free.
 */
export function AppShell({ layout = "header", ...props }: ShellProps) {
  return layout === "side" ? <SideShell {...props} /> : <HeaderShell {...props} />;
}

function HeaderShell({ brand, nav, actions, children }: Omit<ShellProps, "layout" | "topBar" | "user" | "alone">) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          {brand}
          {nav && <nav className="flex gap-1 text-sm">{nav}</nav>}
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

function SideShell({ brand, topBar, user, nav, navLabel, actions, children, flush, alone }: Omit<ShellProps, "layout">) {
  const fallback = (
    <>
      {actions}
      <LanguageSwitch />
    </>
  );
  return (
    <div className={flush ? "flex h-dvh flex-col overflow-hidden lg:flex-row" : "min-h-dvh lg:flex"}>
      {!alone && (
        <aside className="flex shrink-0 flex-col gap-4 border-b border-border bg-card px-4 py-3 lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:shrink-0 lg:px-3 lg:gap-7 lg:border-e lg:border-b-0 lg:py-6">
          <div className="flex items-center justify-between gap-3 px-2">
            {brand}
            <div className="flex items-center gap-2 lg:hidden">{user ? user("corner") : fallback}</div>
          </div>
          {nav && (
            <nav aria-label={navLabel} className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:mx-0 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:px-0">
              {nav}
            </nav>
          )}
          <div className={user ? "mt-auto hidden border-t border-border pt-3 lg:block" : "mt-auto hidden flex-col gap-3 border-t border-border px-2 pt-4 lg:flex"}>{user ? user("foot") : fallback}</div>
        </aside>
      )}
      <div className={flush ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0 flex-1"}>
        {topBar && !alone && (
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-card px-4 lg:px-8">
            {topBar}
          </header>
        )}
        {flush ? (
          <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        ) : (
          <main className="px-6 pt-7 pb-12 lg:px-8">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        )}
      </div>
    </div>
  );
}
