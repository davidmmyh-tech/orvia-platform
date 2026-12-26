import { useT } from "@/lib/i18n";
import type { Post } from "./posts.service";

/** A post's border on its day, always the same width so a change of state moves nothing: red not sent, yellow something stands in its way, green published, none while it simply waits. */
const BORDER = { bad: "border-error", warn: "border-brand-yellow", ok: "border-tone-ok-foreground", none: "border-transparent" } as const;

/**
 * How a post's way out stands, for its chip on the calendar: the border's colour, a word for it
 * (read out, since a colour alone says nothing to a screen reader) and the sentence of its tooltip.
 * Both are null for a post that simply waits for its time.
 */
export function usePostMark(): (post: Post) => { border: string; word: string | null; tip: string | null; /** It will not go out, or did not: its sentence is said in full where a tooltip cannot be (a phone). */ stopped: boolean } {
  const { t, locale } = useT();
  return (post) => {
    const { state, reason, publishedAt } = post.publish;
    const why = reason && reason !== "missed" ? ` ${t(`calendar.publish.reason.${reason}`)}` : "";
    if (state === "scheduled") return reason ? { border: BORDER.warn, word: t("calendar.publish.badge.blocked"), tip: `${t("calendar.publish.blocked")}${why}`, stopped: true } : { border: BORDER.none, word: null, tip: null, stopped: false };
    if (state === "publishing") return { border: BORDER.none, word: t("calendar.publish.badge.publishing"), tip: t("calendar.publish.publishing"), stopped: false };
    if (state === "published") {
      const when = publishedAt ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", numberingSystem: "latn" }).format(new Date(publishedAt)) : null;
      return { border: BORDER.ok, word: t("calendar.publish.badge.published"), tip: when ? t("calendar.publish.published.at", { when }) : t("calendar.publish.published"), stopped: false };
    }
    return { border: BORDER.bad, word: t(`calendar.publish.badge.${state}`), tip: `${t(state === "missed" ? "calendar.publish.missed" : "calendar.publish.failed")}${why}`, stopped: true };
  };
}
