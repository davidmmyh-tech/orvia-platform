import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import { Download, VideoOff } from "lucide-react";
import { useState } from "react";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";
import type { VideoShape } from "./video.service";

/** The player's box in the video's own shape, so it has its room before the video arrives. */
const SHAPE_BOX: Record<VideoShape, string> = {
  tall: "w-52 aspect-[9/16]",
  square: "w-72 aspect-square",
  wide: "w-full max-w-lg aspect-video",
};

/**
 * A video the Videographer made, as it is reviewed (videos.md, Review): a player in the video's
 * shape with its poster, and the file as a download. It never starts by itself, and plays with its
 * sound when it has any (the browser's controls hold it). The file is read
 * like a picture's, with the person's session, and in parts so the player can seek. A file that
 * is gone, or that the browser cannot play, says so in the player's place. UI only.
 */
export function DraftVideo({ workspaceId, fileId, shape }: { workspaceId: string; /** Null: the file was deleted. */ fileId: string | null; /** Null: a plan's video, made tall. */ shape: VideoShape | null }) {
  const { t } = useT();
  /** Which file did not play, or is ready: another draft's video starts again from loading. */
  const [state, setState] = useState<{ fileId: string; is: "ready" | "failed" } | null>(null);
  const box = `relative overflow-hidden rounded-xl border bg-subtle ${SHAPE_BOX[shape ?? "tall"]}`;
  const failed = fileId === null || (state?.fileId === fileId && state.is === "failed");

  if (failed) {
    return (
      <div className={`${box} flex flex-col items-center justify-center gap-2 p-4 text-center text-muted-foreground`}>
        <VideoOff aria-hidden className="size-6" />
        <p role="alert" className="text-[13px]">
          {t(fileId === null ? "team.video.gone" : "team.video.unplayable")}
        </p>
      </div>
    );
  }
  const file = { id: fileId, hasThumbnail: true };
  return (
    <div className="space-y-2">
      <div className={box}>
        {state?.fileId !== fileId && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Loader label={t("team.video.loading")} showLabel={false} />
          </span>
        )}
        {/* No autoplay, so its sound is the person's to start. Credentials go as they do for a picture: the session's cookie, no CORS mode. */}
        <video
          key={fileId}
          aria-label={t("team.video.player")}
          controls
          playsInline
          preload="metadata"
          poster={fileUrl(workspaceId, file)}
          src={fileUrl(workspaceId, file, false)}
          onLoadedMetadata={() => setState({ fileId, is: "ready" })}
          onError={() => setState({ fileId, is: "failed" })}
          className="relative size-full bg-transparent object-contain"
        />
      </div>
      <Button asChild variant="outline" size="sm">
        <a href={`${fileUrl(workspaceId, file, false)}?download=1`}>
          <Download aria-hidden />
          {t("team.video.download")}
        </a>
      </Button>
    </div>
  );
}
