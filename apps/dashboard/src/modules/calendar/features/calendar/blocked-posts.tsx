import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { PlanWay } from "@/lib/plan-banner";
import type { Me } from "@/lib/session";
import type { Post, PublishReason } from "../../shared/posts.service";

/** Reasons the person settles on the channels page. */
export const ON_CHANNELS: readonly PublishReason[] = ["no_account", "reconnect_needed", "choices_needed"];

/**
 * The posts of the month shown that will not go out as they are, by where each is settled: a plan
 * that includes marketing, the channels page, or the post itself. Counts what the API says of each
 * post (`publish.reason` on a scheduled post); no rule of its own. Pure.
 */
export function blockedPosts(posts: readonly Post[]): { total: number; plan: number; channels: number; other: number } {
  const reasons = posts.flatMap((post) => (post.publish.state === "scheduled" && post.publish.reason ? [post.publish.reason] : []));
  const plan = reasons.filter((reason) => reason === "plan_required").length;
  const channels = reasons.filter((reason) => ON_CHANNELS.includes(reason)).length;
  return { total: reasons.length, plan, channels, other: reasons.length - plan - channels };
}

/**
 * Above the calendar (social-publishing.md, States): how many of the month's posts will not go out
 * as they are, why, and the way to settle each kind: a plan for who chooses it (anyone else asks
 * the owner or is told who does), the channels page, or the post itself. Nothing when every post
 * can go out. UI only.
 */
export function BlockedPosts({ workspaceId, posts, account }: { workspaceId: string; posts: readonly Post[]; account?: Me["accounts"][number] }) {
  const { t, locale } = useT();
  const blocked = blockedPosts(posts);
  if (blocked.total === 0) return null;
  const n = (value: number) => new Intl.NumberFormat(locale).format(value);
  const line = (key: "plan" | "channels" | "other", way: ReactNode) =>
    blocked[key] > 0 && (
      <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <span className="min-w-0 flex-1">{t(`calendar.blocked.${key}`, { count: n(blocked[key]) })}</span>
        {way}
      </li>
    );
  return (
    <Alert variant="warning">
      <AlertTitle>{blocked.total === 1 ? t("calendar.blocked.title.one") : t("calendar.blocked.title", { count: n(blocked.total) })}</AlertTitle>
      <AlertDescription>
        <ul className="w-full space-y-2">
          {line("plan", account && !account.deletionScheduledFor && <PlanWay account={account} />)}
          {line(
            "channels",
            <Button asChild variant="outline" size="sm">
              <Link to="/w/$workspaceId/channels" params={{ workspaceId }}>
                {t("calendar.publish.channels")}
              </Link>
            </Button>,
          )}
          {line("other", null)}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
