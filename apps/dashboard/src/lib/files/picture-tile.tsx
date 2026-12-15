import { cn } from "@orvia/ui/lib/utils";
import { ImageOff, X } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { fileUrl } from "./files.service";

/**
 * A small picture of a workspace file, where one was added or sent: it opens the full picture, and
 * `onRemove` adds a remove button. A file deleted since shows as removed: the API says so
 * (`fileId` null), or the picture no longer loads (deleted after the page read it). UI only.
 */
export function PictureTile({
  workspaceId,
  fileId,
  name,
  onRemove,
  className,
}: {
  workspaceId: string;
  /** Null: the file was deleted. */
  fileId: string | null;
  name: string | null;
  onRemove?: () => void;
  className?: string;
}) {
  const { t } = useT();
  const label = name ?? t("library.unnamed");
  // The picture did not load: the file is gone, whatever the page still holds.
  const [gone, setGone] = useState(false);
  const box = cn("relative block size-16 shrink-0 overflow-hidden rounded-lg border bg-subtle", className);
  if (fileId === null || (gone && !onRemove))
    return (
      <span
        role="img"
        aria-label={t("library.removed")}
        title={t("library.removed")}
        className={cn(box, "flex items-center justify-center text-muted-foreground")}
      >
        <ImageOff aria-hidden className="size-5" />
      </span>
    );
  const file = { id: fileId, hasThumbnail: true };
  return (
    <span className={box}>
      <a
        href={fileUrl(workspaceId, file, false)}
        target="_blank"
        rel="noreferrer"
        aria-label={t("library.view", { name: label })}
        title={label}
        className="block size-full outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        <img
          src={fileUrl(workspaceId, file)}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setGone(true)}
          className="size-full object-cover"
        />
      </a>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={t("library.remove", { name: label })}
          className="absolute end-0 top-0 flex size-9 items-start justify-end p-1 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          <span className="flex size-5 items-center justify-center rounded-full bg-foreground text-background">
            <X aria-hidden className="size-3.5" />
          </span>
        </button>
      )}
    </span>
  );
}
