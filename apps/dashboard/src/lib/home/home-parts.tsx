import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { cn } from "@orvistra/ui/lib/utils";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { type ReactNode, useId } from "react";
import { useT } from "../i18n";

/**
 * What the parts of a workspace's home share (workspace-home.md): a section with its heading and a
 * way to the page it sums up, and how a part loads and fails. UI only.
 */

/** A part of the home: a heading, its link, and what it shows. `framed` for a list; numbers sit unframed in their own cards. */
export function HomeSection({ title, action, framed = false, className, children }: { title: string; action?: ReactNode; framed?: boolean; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-4", framed && "rounded-2xl border border-border bg-card p-5", className)}>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="font-display text-lg font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The link at a section's head to the page it sums up. */
export function HomeLink({ to, params, search, children }: { to: string; params: Record<string, string>; search?: Record<string, string>; children: ReactNode }) {
  return (
    <Button asChild variant="ghost" size="sm">
      <Link to={to as never} params={params as never} {...(search ? { search: search as never } : {})}>
        {children}
        <ChevronRight aria-hidden className="rtl:rotate-180" />
      </Link>
    </Button>
  );
}

/** A part loading, in the room its content usually takes. */
export function HomeLoading({ label, className }: { label: string; className?: string }) {
  return <Loader label={label} className={cn("min-h-40 justify-center", className)} />;
}

/** A part that did not load: what, why, and a way to try again. The rest of the home stays usable. */
export function HomeFailed({ what, error, retry }: { what: string; error: unknown; retry: () => void }) {
  const { t } = useT();
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {what} {t(errorKeyOf(error))}
        </span>
        <Button variant="outline" size="sm" onClick={retry}>
          {t("common.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/** A part with nothing to show yet: what that means, and what to do. */
export function HomeEmpty({ text, hint, action }: { text: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-2 px-4 py-6 text-center">
      <p className="font-medium">{text}</p>
      {hint && <p className="max-w-sm text-sm text-muted-foreground">{hint}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
