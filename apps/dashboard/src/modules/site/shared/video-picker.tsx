import { Loader } from "@orvistra/ui/app/loader";
import { cn } from "@orvistra/ui/lib/utils";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { videosQuery } from "@/lib/files/files-queries";
import { fileUrl } from "@/lib/files/files.service";
import { videoLength } from "@/lib/files/video-rules";
import { useT } from "@/lib/i18n";
import type { VideoPending } from "@/modules/team";

/** What the place says of the video asked for it, and what opens it, while it is not there yet. */
const PENDING = {
  making: { says: "site.video.pending.making", open: "site.video.pending.see" },
  review: { says: "site.video.pending.review", open: "site.video.pending.open" },
  failed: { says: "site.video.pending.failed", open: "site.video.pending.see" },
} as const satisfies Record<VideoPending, { says: string; open: string }>;

/**
 * One of the videos the team made for the workspace, chosen for a place in the store
 * (docs/features/videos.md, "On the store"): a template's video setting, or a custom page's video
 * block. Each is shown by its poster, its name and its length; the choice is the file's id.
 * Every state is said: loading, failed with a way to try again, none made yet (with the way to
 * the Videographer's page), and a chosen one that is no longer in the files.
 *
 * `onAskVideo` is where asking the Videographer from here plugs in (videos.md, "On the store"):
 * given, a button beside the list calls it; left out, the picker only links to the Videographer's
 * page. While a video asked for this place is not there yet (`pending`), the picker says so and
 * the button opens that work again. With videos switched off (`askClosed`) it says so, and offers
 * no ask.
 */
/** Whether a video is of the shape a place is drawn for: a tall one on a phone's screen, a wide one on a computer's. One whose size is not known is offered. */
export function fitsShape(file: { width?: number | null; height?: number | null }, shape: "tall" | "square" | "wide" | undefined): boolean {
  if (!shape || !file.width || !file.height) return true;
  return shape === (file.width === file.height ? "square" : file.width > file.height ? "wide" : "tall");
}

export function VideoPicker({
  id,
  workspaceId,
  label,
  value,
  onChange,
  onAskVideo,
  pending = null,
  askClosed = false,
  shape,
}: {
  id: string;
  workspaceId: string;
  /** What the video is for, for the names of the buttons. */
  label: string;
  value: string | null;
  onChange: (fileId: string | null) => void;
  onAskVideo?: () => void;
  pending?: VideoPending | null;
  askClosed?: boolean;
  /** The one shape the place is drawn for: only videos of it are offered, and the one chosen now. */
  shape?: "tall" | "square" | "wide";
}) {
  const { t, locale } = useT();
  const videos = useQuery(videosQuery(workspaceId));

  if (videos.isPending) return <Loader label={t("site.video.loading")} showLabel={false} />;
  if (videos.isError)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {t("site.video.failed")}
          <Button variant="outline" size="sm" onClick={() => void videos.refetch()}>
            {t("site.video.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );

  const { items: all, total } = videos.data;
  const items = all.filter((file) => file.id === value || fitsShape(file, shape));
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  // A video chosen before that is gone from the files: said, and it can be taken off.
  const gone = value !== null && !all.some((file) => file.id === value) && total <= all.length;
  const ask = (
    <div className="space-y-2">
      {onAskVideo && pending && (
        <p role="status" className="text-[13px] font-medium">
          {t(PENDING[pending].says)}
        </p>
      )}
      {askClosed && !pending && <p className="text-[13px] text-muted-foreground">{t("error.ai_video_closed")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {onAskVideo && (pending || !askClosed) && (
          <Button type="button" variant="outline" size="sm" onClick={onAskVideo}>
            {t(pending ? PENDING[pending].open : "site.video.ask")}
          </Button>
        )}
        <Button asChild variant="link" size="sm" className="h-auto p-0">
          <Link to="/w/$workspaceId/team/video" params={{ workspaceId }}>
            {t("site.video.studio")}
          </Link>
        </Button>
      </div>
    </div>
  );

  if (items.length === 0)
    return (
      <div id={id} className="space-y-2">
        <p className="text-[13px] text-muted-foreground">{t(value ? "site.video.gone" : "site.video.none")}</p>
        {value && (
          <Button type="button" variant="outline" size="sm" aria-label={t("site.video.remove", { label })} onClick={() => onChange(null)}>
            {t("site.editor.remove")}
          </Button>
        )}
        {ask}
      </div>
    );
  return (
    <div className="space-y-2">
      <ul id={id} aria-label={t("site.video.choose", { label })} className="grid grid-cols-2 gap-2">
        {items.map((file) => {
          const name = file.name ?? t("site.video.unnamed", { date: date.format(new Date(file.createdAt)) });
          const length = videoLength(file.durationMs);
          const chosen = file.id === value;
          return (
            <li key={file.id}>
              <button
                type="button"
                aria-pressed={chosen}
                aria-label={length ? t("site.video.item", { name, length }) : name}
                onClick={() => onChange(chosen ? null : file.id)}
                className={cn(
                  "group relative block aspect-video w-full overflow-hidden rounded-lg border bg-muted text-start outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  chosen ? "border-primary ring-2 ring-primary" : "border-border",
                )}
              >
                {file.hasThumbnail ? (
                  <img src={fileUrl(workspaceId, file)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                ) : (
                  <span className="flex size-full items-center justify-center text-muted-foreground">
                    <Play aria-hidden className="size-5" />
                  </span>
                )}
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-foreground/70 px-1.5 py-1 text-[12px] text-background">
                  <span className="min-w-0 flex-1 truncate" dir="auto">
                    {name}
                  </span>
                  {length && <span dir="ltr">{length}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {total > all.length && <p className="text-[13px] text-muted-foreground">{t("site.video.newest", { count: items.length })}</p>}
      {gone && <p className="text-[13px] text-muted-foreground">{t("site.video.gone")}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {value && (
          <Button type="button" variant="outline" size="sm" aria-label={t("site.video.remove", { label })} onClick={() => onChange(null)}>
            {t("site.editor.remove")}
          </Button>
        )}
        {ask}
      </div>
    </div>
  );
}
