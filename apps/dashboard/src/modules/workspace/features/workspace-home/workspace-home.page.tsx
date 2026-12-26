import { cn } from "@orvistra/ui/lib/utils";
import { useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { firstName, partOfDay } from "./home-rules";

/** The parts of the home, each drawn by the module that owns it; one left out is not shown. */
export interface HomeParts {
  /** Quick actions beside the greeting. */
  actions?: ReactNode;
  /** While the workspace is not prepared: where to do it. */
  prompt?: ReactNode;
  needsYou?: ReactNode;
  team?: ReactNode;
  store?: ReactNode;
  social?: ReactNode;
  comingUp?: ReactNode;
  /** What is not built yet, last: it asks nothing of the person. */
  comingSoon?: ReactNode;
}

/**
 * A workspace's home (workspace-home.md): a greeting, then what needs the person and how things
 * stand at a glance. Each part is handed in by the route, only when its feature is open; the page
 * lays out what it is given and closes up what it is not. UI only.
 */
export function WorkspaceHomePage({ name, userName, parts }: { name: string; userName: string; parts: HomeParts }) {
  const { t, locale } = useT();
  // Read once: the greeting does not change under the person while the page is open.
  const [now] = useState(() => new Date());
  const part = partOfDay(now.getHours());
  const first = firstName(userName);
  const today = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(now);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">{first ? t(`home.greeting.${part}.named`, { name: first }) : t(`home.greeting.${part}`)}</h1>
          <p className="text-muted-foreground">{t("home.today", { date: today, workspace: name })}</p>
        </div>
        {parts.actions && <div className="flex flex-wrap items-center gap-2">{parts.actions}</div>}
      </header>

      {parts.prompt}

      <Row main={parts.needsYou} side={parts.team} />
      {parts.store}
      <Row main={parts.social} side={parts.comingUp} />
      {parts.comingSoon}
    </div>
  );
}

/** Two parts side by side on wide screens, the first wider; one alone takes the row. */
function Row({ main, side }: { main?: ReactNode; side?: ReactNode }) {
  if (!main && !side) return null;
  return (
    <div className={cn("grid items-start gap-6", main && side && "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}>
      {main}
      {side}
    </div>
  );
}
