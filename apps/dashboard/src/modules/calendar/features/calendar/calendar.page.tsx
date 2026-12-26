import { DndContext, type DragEndEvent, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { Loader, PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@orvistra/ui/ui/tooltip";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Video, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { MarketingBanner } from "@/lib/marketing-banner";
import type { Me } from "@/lib/session";
import type { Post } from "../../shared/posts.service";
import { dayKey, monthOf, movedTo, shiftMonth, weeksOf, weekStartOf } from "./calendar-rules";
import { usePostMark } from "../../shared/post-mark";
import { BlockedPosts, blockedPosts } from "./blocked-posts";
import { PostDialog } from "./post.dialog";
import { useCalendar, useMovePost } from "./use-calendar";

/** A post that went out, or is going out, stays on its day. */
const canMove = (post: Post) => post.publish.state !== "published" && post.publish.state !== "publishing";

/** A post on the month's grid that can be dragged to another day. A short press still opens it. */
function Movable({ post, children }: { post: Post; children: (drag: { ref: (node: HTMLElement | null) => void; listeners: object; dragging: boolean }) => ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: post.id, data: { post }, disabled: !canMove(post) });
  return children({ ref: setNodeRef, listeners: listeners ?? {}, dragging: isDragging });
}

/** A day of the month's grid. While a post is dragged, the days it can go to take it and the others fade. */
function DayCell({ day, label, moving, className, children }: { day: string; label: string; moving: Post | null; className: string; children: ReactNode }) {
  const open = moving !== null && movedTo(moving.scheduledAt, day, new Date()) !== null;
  const { setNodeRef, isOver } = useDroppable({ id: day, disabled: !open });
  const closed = moving !== null && !open && dayKey(new Date(moving.scheduledAt)) !== day;
  return (
    <div ref={setNodeRef} role="gridcell" aria-label={label} className={`${className} ${isOver ? "bg-nav-active" : ""} ${closed ? "opacity-50" : ""}`}>
      {children}
    </div>
  );
}

/**
 * A workspace's calendar (posts-and-calendar.md, The calendar): a month of its posts, on the
 * days the Social manager planned. Opening a post shows it in full, to change and move; on the
 * month's grid a post is also dragged to another day. On a narrow page the month is a list of its
 * days that have posts, each post that will not go out saying why under it, since a phone has no
 * tooltip. Above the month, the posts that will not go out are counted with the way to settle them
 * (BlockedPosts). UI only; see useCalendar.
 */
export function CalendarPage({ workspaceId, account }: { workspaceId: string; /** The workspace's account as `me` carries it: who is looking decides the way to a plan. */ account?: Me["accounts"][number] }) {
  const { t, locale } = useT();
  const weekStart = weekStartOf(locale);
  const [month, setMonth] = useState(() => monthOf(new Date()));
  const [open, setOpen] = useState<string | null>(null);
  const posts = useCalendar(workspaceId, month, weekStart);
  const publishing = useFlag("social_publishing");
  const mark = usePostMark();
  const { move, moveError, clearMoveError } = useMovePost(workspaceId, month, weekStart);
  const [moving, setMoving] = useState<Post | null>(null);
  // A press that moves under 6px is a click, which opens the post; a touch drags after a short hold, so the page still scrolls.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }));
  const dropped = ({ over }: DragEndEvent) => {
    const post = moving;
    setMoving(null);
    const scheduledAt = post && over ? movedTo(post.scheduledAt, String(over.id), new Date()) : null;
    if (post && scheduledAt) move(post, scheduledAt);
  };

  const title = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", numberingSystem: "latn" }).format(new Date(month.year, month.month, 1));
  const header = (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("calendar.title")}</h1>
        <p className="max-w-xl text-muted-foreground">{t(publishing ? "calendar.intro.sent" : "calendar.intro")}</p>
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

  /** A post on its day: where it goes out and when; its border says how that went, and its tooltip why. The rest is one click away, in its window. */
  const chip = (post: Post, drag?: { ref: (node: HTMLElement | null) => void; listeners: object; dragging: boolean }, spelled = false) => {
    const { border, word, tip, stopped } = mark(post);
    const button = (
      <Button key={post.id} ref={drag?.ref} {...drag?.listeners} variant="secondary" size="sm" aria-label={t("calendar.post.open", { text: post.caption.slice(0, 60) })} onClick={() => setOpen(post.id)} className={`w-full justify-between gap-1.5 border-2 px-2.5 ${border} ${drag?.dragging ? "opacity-40" : ""}`}>
        <span className="flex min-w-0 items-center gap-1 font-semibold">
          <span className="truncate">{post.channel ? t(`brief.channel.${post.channel}`) : t("calendar.post.channel.none")}</span>
          {post.video && (
            <>
              <Video aria-hidden className="size-3.5 shrink-0" />
              <span className="sr-only">{t("calendar.post.mark.video")}</span>
            </>
          )}
        </span>
        <span className="shrink-0 text-xs font-normal text-muted-foreground">{times.format(new Date(post.scheduledAt))}</span>
        {word && <span className="sr-only">{word}</span>}
      </Button>
    );
    // The narrow page has no hover: a post that will not go out, or did not, says why under itself.
    if (spelled)
      return (
        <div key={post.id} className="space-y-1">
          {button}
          {stopped && tip && <p className="px-1 text-[13px] font-medium">{tip}</p>}
        </div>
      );
    // No tooltip while a post is dragged: it would follow the pointer over every post it passes.
    if (!tip || moving) return button;
    return (
      <Tooltip key={post.id}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent className="max-w-64">{tip}</TooltipContent>
      </Tooltip>
    );
  };

  return (
    <div className="space-y-5">
      {header}
      {/* Posts that will not go out are said above the month, with the way to settle them: a border on a chip is easy to miss. */}
      {/* One notice about the plan: the posts that wait for it when the month has some, else what going live needs. */}
      {account && blockedPosts(scheduled).plan === 0 && <MarketingBanner account={account} />}
      <BlockedPosts workspaceId={workspaceId} posts={scheduled} account={account} />
      {nothing && month.year === monthOf(new Date()).year && month.month === monthOf(new Date()).month && (
        <div className="space-y-3 rounded-2xl border bg-card px-6 py-8 text-center">
          <h2 className="text-lg font-semibold">{t("calendar.empty.title")}</h2>
          <p className="mx-auto max-w-md text-muted-foreground">{t("calendar.empty.body")}</p>
          <Button asChild variant="outline">
            <Link to="/w/$workspaceId" params={{ workspaceId }}>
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
          {/* A refused move, in a place of its own: nothing on the page moves for it. */}
          {moveError && (
            <div role="alert" className="absolute inset-x-0 bottom-3 z-20 mx-auto flex w-fit max-w-[90%] items-center gap-2 rounded-xl bg-tone-bad py-1.5 ps-4 pe-1.5 text-sm text-tone-bad-foreground">
              {t("calendar.move.failed")} {t(`error.${moveError}` as never)}
              <Button variant="ghost" size="icon-sm" aria-label={t("calendar.move.dismiss")} onClick={clearMoveError} className="text-tone-bad-foreground">
                <X aria-hidden />
              </Button>
            </div>
          )}
          {/* A wide page: the month as weeks. A post is dragged to another day; its window moves it too, by keyboard. Only the day under the pointer takes it: let go over a day it cannot go to, and it stays. */}
          <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={({ active }) => setMoving((active.data.current as { post: Post }).post)} onDragEnd={dropped} onDragCancel={() => setMoving(null)}>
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
                    <DayCell key={key} day={key} label={longDay.format(day)} moving={moving} className={`min-h-28 space-y-1 border-e p-1.5 last:border-e-0 ${outside ? "bg-subtle/50" : ""}`}>
                      <span className={`inline-flex size-7 items-center justify-center rounded-full text-[13px] ${key === today ? "bg-primary font-semibold text-primary-foreground" : outside ? "text-muted-foreground" : ""}`}>{day.getDate()}</span>
                      {(byDay.get(key) ?? []).map((post) => (
                        <Movable key={post.id} post={post}>
                          {(drag) => chip(post, drag)}
                        </Movable>
                      ))}
                    </DayCell>
                  );
                })}
              </div>
            ))}
          </div>
          <DragOverlay dropAnimation={null}>{moving && <div className="pointer-events-none">{chip(moving)}</div>}</DragOverlay>
          </DndContext>
          {/* A narrow page: the days that have posts, in order. */}
          <div className="space-y-3 md:hidden">
            {scheduled.length === 0 ? (
              <p className="rounded-2xl border bg-card px-4 py-6 text-center text-muted-foreground">{t("calendar.month.none")}</p>
            ) : (
              [...byDay.entries()].map(([key, dayPosts]) => (
                <div key={key} className="space-y-1.5 rounded-2xl border bg-card p-3">
                  <h3 className="text-[13px] font-semibold">{longDay.format(new Date(dayPosts[0]!.scheduledAt))}</h3>
                  {dayPosts.map((post) => chip(post, undefined, true))}
                </div>
              ))
            )}
          </div>
        </section>

      </div>

      {opened && <PostDialog key={opened.id} workspaceId={workspaceId} post={opened} account={account} onClose={() => setOpen(null)} />}
    </div>
  );
}
