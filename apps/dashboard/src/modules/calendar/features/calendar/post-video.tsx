import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { ImageIcon, Video, VideoOff } from "lucide-react";
import { useState } from "react";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";
import type { Post } from "../../shared/posts.service";

/** The player's box in the video's own shape, so it has its room before the video arrives. */
const boxOf = (width: number, height: number): string => (width / height < 0.9 ? "w-40 aspect-[9/16]" : width / height > 1.1 ? "w-full max-w-sm aspect-video" : "w-56 aspect-square");

/**
 * A post's video, in its window (posts-and-calendar.md, A post's video): a small player with its
 * poster that never starts by itself, how long it is, and the one choice a person has: send the
 * picture in its place, or put the campaign's video back on. The file is read like a picture's,
 * with the person's session, in parts so the player can seek; one the browser cannot play says so
 * in the player's place. Nothing is shown for a post with no video and none to put back. UI only.
 */
export function PostVideo({ workspaceId, post, locked, changing, error, onChange }: { workspaceId: string; post: Post; /** Out, or on its way: shown, not changed. */ locked: boolean; changing: boolean; /** An errorCode, when the last change was refused. */ error: string | null; onChange: (video: boolean) => void }) {
  const { t } = useT();
  /** Which file is ready, or did not play: another video starts again from loading. */
  const [state, setState] = useState<{ fileId: string; is: "ready" | "failed" } | null>(null);
  const { video } = post;
  if (!video && (!post.videoAvailable || locked)) return null;
  const refused = error && (
    <Alert variant="destructive">
      <AlertDescription>
        {t("calendar.post.video.failed")} {t(`error.${error}` as never)}
      </AlertDescription>
    </Alert>
  );

  if (!video) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
          <p className="min-w-0 flex-1 text-sm">{t("calendar.post.video.back.hint")}</p>
          <Button type="button" variant="outline" size="sm" loading={changing} onClick={() => onChange(true)}>
            <Video aria-hidden />
            {t("calendar.post.video.back")}
          </Button>
        </div>
        {refused}
      </div>
    );
  }

  const file = { id: video.fileId, hasThumbnail: true };
  const mine = state?.fileId === video.fileId ? state.is : null;
  const box = `relative overflow-hidden rounded-xl border bg-subtle ${boxOf(video.width, video.height)}`;
  return (
    <div className="space-y-2">
      {mine === "failed" ? (
        <div className={`${box} flex flex-col items-center justify-center gap-2 p-3 text-center text-muted-foreground`}>
          <VideoOff aria-hidden className="size-6" />
          <p role="alert" className="text-[13px]">
            {t("calendar.post.video.unplayable")}
          </p>
        </div>
      ) : (
        <div className={box}>
          {mine !== "ready" && (
            <span className="absolute inset-0 flex items-center justify-center">
              <Loader label={t("calendar.post.video.loading")} showLabel={false} />
            </span>
          )}
          {/* Silent as made; no autoplay. Credentials go as they do for a picture: the session's cookie, no CORS mode. */}
          <video
            key={video.fileId}
            aria-label={t("calendar.post.video")}
            controls
            playsInline
            preload="metadata"
            poster={fileUrl(workspaceId, file)}
            src={fileUrl(workspaceId, file, false)}
            onLoadedMetadata={() => setState({ fileId: video.fileId, is: "ready" })}
            onError={() => setState({ fileId: video.fileId, is: "failed" })}
            className="relative size-full bg-transparent object-contain"
          />
        </div>
      )}
      <p className="text-[13px] text-muted-foreground">
        {t("calendar.post.video.note", { seconds: String(Math.round(video.durationMs / 1000)) })} {post.fileId && t("calendar.post.video.cover")}
      </p>
      {!locked && (
        <Button type="button" variant="outline" size="sm" loading={changing} onClick={() => onChange(false)}>
          {post.fileId ? <ImageIcon aria-hidden /> : <VideoOff aria-hidden />}
          {t(post.fileId ? "calendar.post.video.off" : "calendar.post.video.off.alone")}
        </Button>
      )}
      {refused}
    </div>
  );
}
