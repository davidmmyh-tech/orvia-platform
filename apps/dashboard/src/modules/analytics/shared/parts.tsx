import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { cn } from "@orvistra/ui/lib/utils";
import { ImageOff } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ApiError } from "@/lib/api";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";

/** Small pieces every analytics screen uses. UI only. */

/** The API's key for what went wrong, or `unknown`. */
export const codeOf = (error: unknown): string => (error instanceof ApiError ? error.errorCode : "unknown");

/** A number, or that the channel does not give it: never a 0 in its place. */
export function Num({ value, format }: { value: number | null; format: (value: number) => string }) {
  const { t } = useT();
  if (value !== null) return <span className="tabular-nums">{format(value)}</span>;
  return (
    <span className="text-muted-foreground">
      <span aria-hidden>–</span>
      <span className="sr-only">{t("analytics.notGiven")}</span>
    </span>
  );
}

/** A read that failed: what happened, in the error's own words, and a way to try again. */
export function LoadFailed({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying?: boolean }) {
  const { t } = useT();
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {t("analytics.loadFailed")} {t(`error.${codeOf(error)}` as never)}
        </span>
        <Button variant="outline" size="sm" loading={retrying} onClick={onRetry}>
          {t("analytics.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/** A card with a heading: the frame of every table and list on these pages. */
export function Panel({ title, note, children, className }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn("relative space-y-3 rounded-2xl border bg-card p-5", className)}>
      <div className="space-y-1">
        <h3 className="text-base font-semibold">{title}</h3>
        {note && <p className="text-[13px] text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * A post's picture, read from our own storage through the files route (never from the channel).
 * A post without one, or whose file is gone, shows a still tile of the same size.
 */
export function PostPicture({ workspaceId, fileId, large = false, className }: { workspaceId: string; fileId: string | null; large?: boolean; className?: string }) {
  const [gone, setGone] = useState(false);
  const box = cn("flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-subtle text-muted-foreground", large ? "aspect-square w-full max-w-sm rounded-2xl" : "size-12", className);
  if (!fileId || gone)
    return (
      <span aria-hidden className={box}>
        <ImageOff className={large ? "size-8" : "size-5"} />
      </span>
    );
  return (
    <span className={box}>
      <img src={fileUrl(workspaceId, { id: fileId, hasThumbnail: true }, !large)} alt="" loading="lazy" decoding="async" onError={() => setGone(true)} className="size-full object-cover" />
    </span>
  );
}
