import { errorKeyOf } from "@orvistra/api-client/form";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { cn } from "@orvistra/ui/lib/utils";
import { type ComponentProps, type ReactNode, useState } from "react";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import type { ROLE_IDS } from "@/lib/roles/role-ids";
import { isInRow, useReviewFrame } from "./review-frame";
import { type ReviewHold, useReviewPlace } from "./review-place";

/** Where the work a card shows stands, for telling it: on its way, waiting for the person, or neither. */
export type ReviewPhase = "making" | "ready" | "settled";

/**
 * The frame of a review card in the chat (ai-and-chat.md, Reviewing in the chat): whose work it
 * is, its name, where it stands, and what its module puts inside. The same frame whichever module
 * drew it, in a chat and in what waits for the person. `workId` marks it for a link that leads to
 * it (`?work=`). A draft that becomes ready while the card is on screen is announced politely; the
 * rest of the card changes in silence, as it sits inside the chat's own log. Opened from a row that
 * already says some of it, it draws the rest (review-frame.ts). A draft a newer card would take the
 * place of (`hold`) no longer waits: it is told as outdated. UI only.
 */
export function ReviewCard({ workId, role, title, badge: stands, phase: at, hold = null, children }: { workId: string; role: (typeof ROLE_IDS)[number]; title: string; badge: ReactNode; phase: ReviewPhase; hold?: ReviewHold | null; children?: ReactNode }) {
  const { t } = useT();
  const outdated = at === "ready" && hold?.why === "changing";
  const phase = outdated ? "settled" : at;
  const badge = outdated ? <ReviewBadge state="outdated" /> : stands;
  const told = useReadyAnnouncement(phase);
  const frame = useReviewFrame();
  return (
    <article aria-label={title} aria-live="off" data-review={workId} tabIndex={-1} className={cn("relative min-w-0 scroll-mt-4 space-y-3 rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-focus", frame === "alone" && "border border-border bg-background p-3 sm:p-4")}>
      {/* First, not last: out of the flow, it would leave a gap under the card's last line. */}
      <p role="status" aria-live="polite" className="sr-only">
        {told ? t("review.ready", { title }) : ""}
      </p>
      {frame === "in_row" && phase !== "ready" && badge}
      {!isInRow(frame) && (
      <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <AgentAvatar id={role} size={28} />
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-[13px] text-muted-foreground">{t(`roles.${role}.name`)}</p>
          {/* The words keep their own direction, and sit beside the avatar in either layout. */}
          <h3 className="text-sm font-semibold break-words">
            <bdi>{title}</bdi>
          </h3>
        </div>
        {badge}
      </header>
      )}
      {children}
    </article>
  );
}

/** Whether to say the draft is ready: only one that became ready while the card was looked at, not one found ready. */
function useReadyAnnouncement(phase: ReviewPhase): boolean {
  const [before, setBefore] = useState(phase);
  const [told, setTold] = useState(false);
  if (before !== phase) {
    setBefore(phase);
    setTold(before === "making" && phase === "ready");
  }
  return told;
}

type Tone = ComponentProps<typeof Badge>["variant"];
/** The badge of a kind of work that has no status badge of its own: one tone per meaning, as a task's. */
export const REVIEW_TONE = { making: "info", waiting: "warn", approved: "ok", done: "ok", discarded: "off", outdated: "off", failed: "bad" } as const satisfies Record<string, Tone>;
export function ReviewBadge({ state }: { state: keyof typeof REVIEW_TONE }) {
  const { t } = useT();
  return <Badge variant={REVIEW_TONE[state]}>{t(`review.${state}`)}</Badge>;
}

/** The work is on its way: what is happening, and that it comes back here. */
export function ReviewMaking({ label }: { label: string }) {
  const { t } = useT();
  return (
    <div className="space-y-1">
      <Loader inline label={label} />
      <p className="text-[13px] text-muted-foreground">{t("review.making.back")}</p>
    </div>
  );
}

/**
 * A card whose work is not read yet, or could not be: loading; deleted since (an answer, not an
 * error); or did not load, with why and a way to try again.
 */
export function ReviewUnread({ workId, error, onRetry }: { workId: string; /** Null while it loads. */ error: unknown; onRetry: () => void }) {
  const { t } = useT();
  const frame = useReviewFrame();
  const gone = error instanceof ApiError && error.status === 404;
  return (
    // Not marked while it loads: a link that leads here waits for the card that takes this one's place.
    <div data-review={error == null ? undefined : workId} tabIndex={-1} className={cn("rounded-xl text-[13px] outline-none", frame === "alone" && "border border-border bg-background p-3 sm:p-4")}>
      {error == null ? (
        <Loader inline label={t("review.loading")} />
      ) : gone ? (
        <p className="text-muted-foreground">{t("review.removed")}</p>
      ) : (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-error">
            {t("review.loadFailed")} {t(errorKeyOf(error))}
          </p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            {t("review.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The way to the card that has the newer version, where the place can lead to it. */
export function ShowNewer({ cardId }: { cardId: string }) {
  const { t } = useT();
  const { show } = useReviewPlace();
  if (!show) return null;
  return (
    <Button variant="outline" size="sm" onClick={() => show(cardId)}>
      {t("review.newer.show")}
    </Button>
  );
}

/**
 * In place of the answers of a draft that a newer card would take the place of (ai-and-chat.md,
 * When a card is outdated): why it is not answered here, and the way to that card. Put aside, the
 * draft has its answers again.
 */
export function ReviewChanging({ by }: { by: string }) {
  const { t } = useT();
  return (
    <ReviewEffect>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 basis-60">{t("review.hold.changing")}</p>
        <ShowNewer cardId={by} />
      </div>
    </ReviewEffect>
  );
}

/** Under a draft's answers while they wait for what is being written: why they do. Its own line, last, so no button moves as it comes and goes. */
export function ReviewWaits({ hold }: { hold: ReviewHold | null }) {
  const { t } = useT();
  if (hold?.why !== "answering") return null;
  return <p className="basis-full text-[13px] text-muted-foreground">{t("review.hold.answering")}</p>;
}

/** A draft whose place was taken: that it is outdated, and the way to the newer one (`by`). */
export function ReviewOutdated({ by }: { by: string }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted-foreground">
      <p className="min-w-0 flex-1 basis-60">{t("review.outdated.detail")}</p>
      <ShowNewer cardId={by} />
    </div>
  );
}

/** What approving does, or did, in plain words: always above the buttons, as the last thing read before deciding. */
export function ReviewEffect({ children }: { children: ReactNode }) {
  return <div className="space-y-1 rounded-lg bg-subtle px-3 py-2 text-[13px]">{children}</div>;
}
