import { Loader } from "@orvistra/ui/app/loader";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Heart } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Comment } from "../../shared/analytics.service";
import { LoadFailed, Panel } from "../../shared/parts";
import { useAnalyticsFormat } from "../../shared/use-analytics-format";
import type { usePost } from "./use-post";

type Reply = Comment["replies"][number];

/** One comment or answer: who wrote it (their initial stands in for a picture, which would come from the channel), when, the words, its likes. */
function CommentLine({ comment, reply = false }: { comment: Reply; reply?: boolean }) {
  const { t } = useT();
  const format = useAnalyticsFormat();
  const author = comment.author ?? t("analytics.comments.someone");
  return (
    <div className="flex gap-3">
      <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-subtle font-semibold text-muted-foreground ${reply ? "size-7 text-xs" : "size-9 text-sm"}`}>
        {[...author][0]?.toUpperCase()}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          <bdi className="font-semibold text-foreground">{author}</bdi>
          {comment.fromOwner && <Badge variant="info">{t("analytics.comments.owner")}</Badge>}
          {comment.at && <span>{format.moment(comment.at)}</span>}
        </p>
        <p className="whitespace-pre-wrap break-words text-sm">
          <bdi>{comment.text}</bdi>
        </p>
        {comment.likes !== null && comment.likes > 0 && (
          <p className="flex items-center gap-1 text-[13px] text-muted-foreground">
            <Heart aria-hidden className="size-3.5" />
            <span className="tabular-nums">{t("analytics.comments.likes", { count: format.short(comment.likes) })}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * A post's comments (social-analytics.md, Comments): read from the channel when the page opens,
 * newest first, to read only. Loading, none, not given by the channel and failed each have their
 * words; a failure leaves the rest of the post's page as it is. UI only.
 */
export function PostComments({ comments, items, state }: { comments: ReturnType<typeof usePost>["comments"]; items: Comment[]; state: ReturnType<typeof usePost>["commentsState"] }) {
  const { t } = useT();
  return (
    <Panel title={t("analytics.comments.title")} note={t("analytics.comments.note")}>
      {comments.isPending ? (
        <div className="flex h-40 items-center justify-center">
          <Loader />
        </div>
      ) : comments.isError && items.length === 0 ? (
        <LoadFailed error={comments.error} onRetry={() => void comments.refetch()} retrying={comments.isFetching} />
      ) : state === "not_given" ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("analytics.comments.notGiven")}</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("analytics.comments.none")}</p>
      ) : (
        <>
          <ul className="space-y-5">
            {items.map((comment) => (
              <li key={comment.id} className="space-y-3">
                <CommentLine comment={comment} />
                {comment.replies.length > 0 && (
                  <ul className="space-y-3 ps-12">
                    {comment.replies.map((reply) => (
                      <li key={reply.id}>
                        <CommentLine comment={reply} reply />
                      </li>
                    ))}
                  </ul>
                )}
                {comment.replyCount !== null && comment.replyCount > comment.replies.length && <p className="ps-12 text-[13px] text-muted-foreground">{t("analytics.comments.moreReplies", { count: comment.replyCount - comment.replies.length })}</p>}
              </li>
            ))}
          </ul>
          {/* More could not be read: what is here stays, and the way to ask again with it. */}
          {comments.isError && <LoadFailed error={comments.error} onRetry={() => void comments.fetchNextPage()} retrying={comments.isFetchingNextPage} />}
          {comments.hasNextPage && !comments.isError && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" loading={comments.isFetchingNextPage} onClick={() => void comments.fetchNextPage()}>
                {t("analytics.showMore")}
              </Button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
