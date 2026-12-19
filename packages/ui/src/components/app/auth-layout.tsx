import { LogoTile } from "@orvistra/brand";
import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { LanguageSwitch } from "./language-switch";

type AuthLayoutProps = {
  /** The app's name, for the logo's accessible title. */
  brandName: string;
  title: string;
  description?: string;
  children: ReactNode;
  wide?: boolean;
  /**
   * A brand panel beside the form (the dashboard's sign-in and sign-up). From 1024px wide it takes
   * the start half of the page; below that it is hidden and the form stands alone.
   */
  aside?: ReactNode;
  /** Where the logo leads (the public website), and that link's name. Without it the logo is not a link. */
  home?: { href: string; label: string };
};

/** The logo, as a link home when there is one. */
function HomeLogo({ brandName, home }: { brandName: string; home?: AuthLayoutProps["home"] }) {
  if (!home) return <LogoTile size={44} title={brandName} />;
  return (
    <a
      href={home.href}
      aria-label={home.label}
      className="inline-flex rounded-xl focus-visible:ring-4 focus-visible:ring-focus focus-visible:outline-none"
    >
      <LogoTile size={44} decorative />
    </a>
  );
}

/** Sign-in and other pages before the app shell: a centered card, or the form beside a brand panel. */
export function AuthLayout({ brandName, title, description, children, wide = false, aside, home }: AuthLayoutProps) {
  if (!aside) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-10">
        <div className="absolute end-4 top-4">
          <LanguageSwitch />
        </div>
        <Card className={wide ? "w-full max-w-md" : "w-full max-w-sm"}>
          <CardHeader className="justify-items-center gap-3 text-center">
            <HomeLogo brandName={brandName} home={home} />
            <CardTitle>
              <h1 className="text-2xl font-semibold">{title}</h1>
            </CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    );
  }

  return (
    // From 1024px the page is exactly the window: the panel never scrolls, and only the form side
    // does, when its form is taller than the window.
    <div className="grid min-h-dvh lg:h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:overflow-hidden">
      <div className="hidden min-h-0 p-3 lg:block">{aside}</div>
      <div className="relative flex min-h-0 flex-col items-center px-6 py-16 lg:overflow-y-auto lg:py-10">
        <div className="absolute end-4 top-4">
          <LanguageSwitch />
        </div>
        <div className="my-auto w-full max-w-md space-y-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
          <div className="space-y-3">
            <HomeLogo brandName={brandName} home={home} />
            <h1 className="text-3xl font-semibold">{title}</h1>
            {description && <p className="text-muted-foreground">{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
