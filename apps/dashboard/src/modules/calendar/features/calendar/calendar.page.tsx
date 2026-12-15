import { Loader, PageLoader } from "@orvia/ui/app/loader";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { Post } from "../../shared/posts.service";
import { dayKey, monthOf, shiftMonth, weeksOf, weekStartOf } from "./calendar-rules";
import { PostDialog } from "./post.dialog";
import { useCalendar } from "./use-calendar";

/**
 * A workspace's calendar (posts-and-calendar.md, The calendar): a month of its posts, on the
 * days the Social manager planned. Opening a post shows it in full, to change and move. On a narrow page the month is a list of its days that have posts. UI only; see
 * useCalendar.
 */
export function CalendarPage({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const weekStart = weekStartOf(locale);
  const [month, setMonth] = useState(() => monthOf(new Date()));
  const [open, setOpen] = useState<string | null>(null);
  const posts = useCalendar(workspaceId, month, weekStart);

  const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", numberingSystem: "latn" }).format(new Date(month.year, month.month, 1));
  const header = (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("calendar.title")}</h1>
        <p className="max-w-xl text-muted-foreground">{t("calendar.intro")}</p>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setMonth(monthOf(new Date()))}>
          {t("calendar.today")}
        </Button>
        <Button variant="outline" size="icon" aria-label={t("calendar.previous")} onClick={() => setMonth(shiftMonth(month, -1))}>
          <ChevronLeft aria-hidden className="rtl:rotate-180" />
        </Button>
        <h2 aria-live="polite" className="min-w-36 text-center text-base font-semibold">
          {title}
        </h2>
        <Button variant="outline" size="icon" aria-label={t("calendar.next")} onClick={() => setMonth(shiftMonth(month, 1))}>
          <ChevronRight aria-hidden className="rtl:rotate-180" />
        </Button>
      </div>
    </header>
  );

  if (posts.isPending) return <PageLoader />;
  if (posts.isError) {
    return (
      <div className="space-y-5">
        {header}
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t("calendar.loadFailed")}
            <Button variant="outline" size="sm" onClick={() => void posts.refetch()}>
              {t("calendar.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const scheduled = posts.data.posts;
  const byDay = new Map<string, Post[]>();
  for (const post of scheduled) {
    const key = dayKey(new Date(post.scheduledAt));
    byDay.set(key, [...(byDay.get(key) ?? []), post]);
  }
  const weeks = weeksOf(month, weekStart);
  const today = dayKey(new Date());
  const times = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", numberingSystem: "latn" });
  const weekdays = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const longDay = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" });
  const opened = scheduled.find((post) => post.id === open) ?? null;
  const nothing = scheduled.length === 0;

  /** A post on its day: where it goes out and when. The rest is one click away, in its window. */
  const chip = (post: Post) => (
    <Button key={post.id} variant="secondary" size="sm" aria-label={t("calendar.post.open", { text: post.caption.slice(0, 60) })} onClick={() => setOpen(post.id)} className="h-9 w-full justify-between gap-1.5 px-2.5">
      <span className="truncate font-semibold">{post.channel ? t(`brief.channel.${post.channel}`) : t("calendar.post.channel.none")}</span>
      <span className="shrink-0 text-xs font-normal text-muted-foreground">{times.format(new Date(post.scheduledAt))}</span>
    </Button>
  );

  return (
    <div className="space-y-5">
      {header}
      {nothing && month.year === monthOf(new Date()).year && month.month === monthOf(new Date()).month && (
        <div className="space-y-3 rounded-2xl border bg-card px-6 py-8 text-center">
          <h2 className="text-lg font-semibold">{t("calendar.empty.title")}</h2>
          <p className="mx-auto max-w-md text-muted-foreground">{t("calendar.empty.body")}</p>
          <Button asChild variant="outline">
            <Link to="/w/$workspaceId/campaigns" params={{ workspaceId }}>
              {t("calendar.empty.open")}
            </Link>
          </Button>
        </div>
      )}

      <div>
        <section aria-label={title} className="relative min-w-0">
          {posts.isPlaceholderData && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60">
              <Loader label={t("calendar.loading")} />
            </div>
          )}
          {/* A wide page: the month as weeks. */}
          <div role="grid" aria-label={title} className="hidden overflow-hidden rounded-2xl border bg-card md:block">
            <div role="row" className="grid grid-cols-7 border-b bg-subtle text-center text-[13px] font-semibold text-muted-foreground">
              {weeks[0]!.map((day) => (
                <div key={day.getDay()} role="columnheader" className="px-2 py-2">
                  {weekdays.format(day)}
                </div>
              ))}
            </div>
            {weeks.map((week) => (
              <div key={dayKey(week[0]!)} role="row" className="grid grid-cols-7 border-b last:border-b-0">
                {week.map((day) => {
                  const key = dayKey(day);
                  const outside = day.getMonth() !== month.month;
                  return (
                    <div key={key} role="gridcell" aria-label={longDay.format(day)} className={`min-h-28 space-y-1 border-e p-1.5 last:border-e-0 ${outside ? "bg-subtle/50" : ""}`}>
                      <span className={`inline-flex size-7 items-center justify-center rounded-full text-[13px] ${key === today ? "bg-primary font-semibold text-primary-foreground" : outside ? "text-muted-foreground" : ""}`}>{day.getDate()}</span>
                      {(byDay.get(key) ?? []).map(chip)}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {/* A narrow page: the days that have posts, in order. */}
          <div className="space-y-3 md:hidden">
            {scheduled.length === 0 ? (
              <p className="rounded-2xl border bg-card px-4 py-6 text-center text-muted-foreground">{t("calendar.month.none")}</p>
            ) : (
              [...byDay.entries()].map(([key, dayPosts]) => (
                <div key={key} className="space-y-1.5 rounded-2xl border bg-card p-3">
                  <h3 className="text-[13px] font-semibold">{longDay.format(new Date(dayPosts[0]!.scheduledAt))}</h3>
                  {dayPosts.map(chip)}
                </div>
              ))
            )}
          </div>
        </section>

      </div>

      {opened && <PostDialog key={opened.id} workspaceId={workspaceId} post={opened} onClose={() => setOpen(null)} />}
    </div>
  );
}
