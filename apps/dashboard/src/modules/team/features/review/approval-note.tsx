import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import type { UseQueryResult } from "@tanstack/react-query";
import { ReviewEffect } from "@/lib/review/review-card";
import { useT } from "@/lib/i18n";
import type { TaskApproval } from "../../shared/task.service";

/** How many of the posts an approval puts on the calendar are named; the rest are counted. */
const POSTS_NAMED = 3;

/**
 * What approving a draft does, in plain words, from what the API answers (plan-and-tasks.md, What
 * approving does): saved to the files, one step of its campaign, or the campaign's last one, whose
 * posts go out where and when it says. What would stop a post is said with it. UI only.
 */
export function ApprovalNote({ approval }: { approval: UseQueryResult<TaskApproval> }) {
  const { t, locale } = useT();
  if (approval.isPending)
    return (
      <ReviewEffect>
        <Loader inline label={t("team.approval.loading")} />
      </ReviewEffect>
    );
  if (approval.isError)
    return (
      <ReviewEffect>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            {t("team.approval.loadFailed")} {t(errorKeyOf(approval.error))}
          </p>
          <Button variant="outline" size="sm" onClick={() => void approval.refetch()}>
            {t("team.retry")}
          </Button>
        </div>
      </ReviewEffect>
    );
  const { effect, mayApprove, starts, remaining, posts, publishing } = approval.data;
  const count = new Intl.NumberFormat(locale);
  const names = new Intl.ListFormat(locale, { type: "conjunction" });
  const when = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", numberingSystem: "latn" });
  const line = (post: TaskApproval["posts"][number]) => {
    const goes = post.atOnce ? t("team.approval.atOnce") : when.format(new Date(post.at));
    return post.channel ? t("team.approval.post", { channel: t(`brief.channel.${post.channel}`), when: goes }) : t("team.approval.post.noChannel", { when: goes });
  };
  const more = posts.length - POSTS_NAMED;
  return (
    <ReviewEffect>
      {effect === "campaign_created" && posts.length > 0 ? (
        <>
          <p className="font-medium">{t(!publishing ? "team.approval.created.planned" : posts.length === 1 ? "team.approval.created.one" : "team.approval.created", { count: count.format(posts.length) })}</p>
          <ul className="list-disc space-y-1 ps-5">
            {posts.slice(0, POSTS_NAMED).map((post, index) => (
              <li key={index}>
                {line(post)}
                {post.reason && (
                  <span className="block text-muted-foreground">
                    {/* The calendar says "missed" of a post it had; this one is not on it yet, and can still be given another time. */}
                    {post.reason === "missed" ? t("team.approval.post.missed") : `${t("team.approval.post.blocked")} ${t(`calendar.publish.reason.${post.reason}`)}`}
                  </span>
                )}
              </li>
            ))}
            {more > 0 && <li>{t(more === 1 ? "team.approval.posts.more.one" : "team.approval.posts.more", { count: count.format(more) })}</li>}
          </ul>
        </>
      ) : (
        <p>
          {effect === "campaign_created"
            ? t("team.approval.created.none")
            : effect === "campaign_continues"
              ? t(remaining === 1 ? "team.approval.campaign_continues.one" : "team.approval.campaign_continues", { count: count.format(remaining) })
              : t(`team.approval.${effect}`)}
        </p>
      )}
      {starts.length > 0 && <p>{t(starts.length === 1 ? "team.approval.starts.one" : "team.approval.starts", { roles: names.format(starts.map((role) => t(`roles.${role}.name`))) })}</p>}
      {!mayApprove && <p className="font-medium">{t("review.managers")}</p>}
    </ReviewEffect>
  );
}
