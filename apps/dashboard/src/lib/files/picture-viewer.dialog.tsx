import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { KeyboardEvent } from "react";
import { useT } from "@/lib/i18n";
import { fileUrl } from "./files.service";

export interface ViewedPicture {
  fileId: string;
  name: string;
}

/**
 * A set of pictures seen large, one at a time: the arrows on screen and on the keyboard go to the
 * one before and after. The picture's box is the same for every picture, so going through the
 * set moves nothing. `at` is the picture shown, from 0; null closes it. UI only.
 */
export function PictureViewerDialog({ workspaceId, pictures, at, onAt }: { workspaceId: string; pictures: readonly ViewedPicture[]; at: number | null; onAt: (at: number | null) => void }) {
  const { t } = useT();
  const shown = at === null ? null : (pictures[at] ?? null);
  const go = (by: number) => at !== null && onAt((at + by + pictures.length) % pictures.length);
  const onKeyDown = (event: KeyboardEvent) => {
    if (pictures.length < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    // The arrow that points where the next picture is, in either direction of reading.
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    go(event.key === "ArrowRight" ? forward : -forward);
  };
  return (
    <Dialog open={shown !== null} onOpenChange={(open) => !open && onAt(null)}>
      {shown && at !== null && (
        <DialogContent className="sm:max-w-3xl" onKeyDown={onKeyDown}>
          <DialogHeader>
            <DialogTitle dir="auto">{shown.name}</DialogTitle>
            <DialogDescription>{t("library.viewer.count", { n: String(at + 1), count: String(pictures.length) })}</DialogDescription>
          </DialogHeader>
          <div className="flex h-[min(60dvh,34rem)] items-center justify-center overflow-hidden rounded-xl border bg-subtle">
            <img key={shown.fileId} src={fileUrl(workspaceId, { id: shown.fileId, hasThumbnail: false }, false)} alt={shown.name} className="max-h-full max-w-full object-contain" />
          </div>
          {pictures.length > 1 && (
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => go(-1)}>
                <ChevronLeft aria-hidden className="rtl:rotate-180" />
                {t("library.viewer.previous")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => go(1)}>
                {t("library.viewer.next")}
                <ChevronRight aria-hidden className="rtl:rotate-180" />
              </Button>
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}
