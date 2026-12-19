import { errorKeyOf } from "@orvistra/api-client/form";
import { FileDropzone } from "@orvistra/ui/app/file-dropzone";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { cn } from "@orvistra/ui/lib/utils";
import { Check } from "lucide-react";
import { type KeyboardEvent, useId } from "react";
import { useT } from "@/lib/i18n";
import { fileUrl, type WorkspaceFile } from "./files.service";
import { blockedReason, PICTURE_KINDS } from "./library-rules";
import { ACCEPTED_TYPES, MAX_PHOTOS_AT_ONCE, MAX_UPLOAD_BYTES } from "./upload-rules";
import { useFileLibrary } from "./use-file-library";

interface LibraryProps {
  workspaceId: string;
  /** How many more can be added where the picker was opened. */
  max: number;
  /** The files already added there: shown, and not offered again. */
  alreadyAdded?: readonly string[];
  /** The storage the account has left, for uploads from here; null when it has no limit. */
  leftBytes: number | null;
  onAdd: (files: WorkspaceFile[]) => void;
}

/**
 * The library picker (files-and-storage.md, Pictures in chat and the library): choose pictures the
 * workspace already has, or upload new ones without leaving the page. The same dialog wherever a
 * picture is asked for. It starts empty each time it opens. UI only; see useFileLibrary.
 */
export function FileLibraryDialog({
  open,
  onOpenChange,
  ...library
}: LibraryProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("library.title")}</DialogTitle>
          <DialogDescription>{t("library.description")}</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so what was chosen last time is gone. */}
        <Library {...library} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Library({
  workspaceId,
  max,
  alreadyAdded = [],
  leftBytes,
  onAdd,
  onClose,
}: LibraryProps & { onClose: () => void }) {
  const { t } = useT();
  const id = useId();
  const library = useFileLibrary(workspaceId, max, leftBytes);
  const { files, items, chosen, upload } = library;
  const count = chosen.length;
  const filters = [undefined, ...PICTURE_KINDS] as const;

  /** Arrows move through the grid; Home and End go to its ends. Tab leaves it. */
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const tiles = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="checkbox"]'));
    const at = tiles.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    // The tiles in the first row tell how many a row holds.
    const perRow = Math.max(1, tiles.filter((tile) => tile.offsetTop === tiles[0]!.offsetTop).length);
    const step: Record<string, number> = {
      ArrowRight: forward,
      ArrowLeft: -forward,
      ArrowDown: perRow,
      ArrowUp: -perRow,
      Home: -at,
      End: tiles.length - 1 - at,
    };
    const move = step[event.key];
    if (move === undefined) return;
    event.preventDefault();
    tiles[Math.min(tiles.length - 1, Math.max(0, at + move))]?.focus();
  };

  return (
    <>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pe-1">
        {max <= 0 && (
          <Alert>
            <AlertDescription>{t("library.none")}</AlertDescription>
          </Alert>
        )}

        {library.canUpload && max > 0 && (
          <section className="space-y-2" role="group" aria-labelledby={`${id}-upload`}>
            <h3 id={`${id}-upload`} className="text-sm font-semibold">
              {t("library.upload.label")}
            </h3>
            <FileDropzone
              id={`${id}-zone`}
              value={[]}
              onChange={upload.send}
              accept={ACCEPTED_TYPES.photo}
              maxSize={MAX_UPLOAD_BYTES}
              maxFiles={MAX_PHOTOS_AT_ONCE}
              disabled={upload.pending}
              aria-describedby={`${id}-types`}
              className="[&>div]:py-5"
            />
            <p id={`${id}-types`} className="text-[13px] text-muted-foreground">
              {t("library.upload.types")}
            </p>
            {upload.pending && (
              <p role="status" className="text-[13px] font-semibold">
                {t("library.upload.sending")}
              </p>
            )}
            {upload.noSpace && (
              <Alert variant="destructive">
                <AlertDescription>{t("library.upload.noSpace")}</AlertDescription>
              </Alert>
            )}
            {upload.error != null && !upload.noSpace && (
              <Alert variant="destructive">
                <AlertDescription>{t(errorKeyOf(upload.error))}</AlertDescription>
              </Alert>
            )}
            {upload.leftOut > 0 && (
              <Alert>
                <AlertDescription>
                  {t("library.upload.leftOut", { count: upload.leftOut })}
                </AlertDescription>
              </Alert>
            )}
          </section>
        )}

        <section className="space-y-3" aria-labelledby={`${id}-files`}>
          <h3 id={`${id}-files`} className="text-sm font-semibold">
            {t("library.files.label")}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t("library.filter")} className="flex flex-wrap gap-1">
              {filters.map((kind) => (
                <Button
                  key={kind ?? "all"}
                  type="button"
                  size="sm"
                  variant={library.kind === kind ? "secondary" : "ghost"}
                  aria-pressed={library.kind === kind}
                  onClick={() => library.setKind(kind)}
                >
                  {t(`library.filter.${kind ?? "all"}`)}
                </Button>
              ))}
            </div>
            <Input
              type="search"
              aria-label={t("library.search")}
              placeholder={t("library.search")}
              value={library.search}
              onChange={(event) => library.setSearch(event.target.value)}
              className="h-9 min-w-40 flex-1"
            />
          </div>

          {files.isPending && (
            <div className="flex justify-center py-10">
              <Loader label={t("library.loading")} showLabel={false} />
            </div>
          )}

          {files.isError && (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center gap-3">
                {t("library.loadFailed")}
                <Button variant="outline" size="sm" onClick={() => files.refetch()}>
                  {t("library.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {files.isSuccess && items.length === 0 && library.filtered && (
            <div className="space-y-3 py-6 text-center">
              <p className="text-muted-foreground">{t("library.noMatch")}</p>
              <Button variant="outline" size="sm" onClick={library.clear}>
                {t("library.clear")}
              </Button>
            </div>
          )}

          {files.isSuccess && items.length === 0 && !library.filtered && (
            <div className="space-y-1 py-6 text-center">
              <p className="font-medium">{t("library.empty")}</p>
              <p className="text-muted-foreground">
                {t(library.canUpload ? "library.empty.upload" : "library.empty.member")}
              </p>
            </div>
          )}

          {items.length > 0 && (
            <>
              <ul
                aria-labelledby={`${id}-files`}
                className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5"
                onKeyDown={onKeyDown}
              >
                {items.map((file) => {
                  const name = file.name ?? t("library.unnamed");
                  const picked = chosen.some((one) => one.id === file.id);
                  const reason = blockedReason(file, alreadyAdded);
                  // At the limit the rest dim; the reason is said once, under the grid.
                  const blocked = reason !== null || (!picked && library.full);
                  const reasonId = reason ? `${id}-${file.id}-why` : undefined;
                  return (
                    <li key={file.id} className="space-y-1">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={picked}
                        aria-disabled={blocked || undefined}
                        aria-label={name}
                        aria-describedby={reasonId}
                        title={name}
                        onClick={() => !blocked && library.toggle(file)}
                        className={cn(
                          "relative block aspect-square w-full overflow-hidden rounded-lg border bg-subtle outline-none",
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                          picked && "border-2 border-primary",
                          blocked ? "cursor-not-allowed" : "cursor-pointer hover:border-primary",
                        )}
                      >
                        {file.hasThumbnail ? (
                          <img
                            src={fileUrl(workspaceId, file)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className={cn("size-full object-contain", blocked && "opacity-40")}
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center p-2 text-[13px] text-muted-foreground">
                            {name}
                          </span>
                        )}
                        {picked && (
                          <span className="absolute end-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <Check aria-hidden className="size-4" />
                          </span>
                        )}
                      </button>
                      {reason && (
                        <p id={reasonId} className="text-[13px] text-muted-foreground">
                          {t(`library.reason.${reason}`)}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-[13px] text-muted-foreground">
                  {t("library.shown", { shown: items.length, total: library.total })}
                </p>
                {files.hasNextPage && (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={files.isFetchingNextPage}
                    onClick={() => files.fetchNextPage()}
                  >
                    {t("library.more")}
                  </Button>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <DialogFooter className="items-center gap-3 sm:justify-between">
        <p role="status" className="text-[13px] font-semibold">
          {max > 0 && t("library.count", { count, max })}
          {max > 0 && library.full && <span className="font-normal"> {t("library.full")}</span>}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("library.cancel")}
          </Button>
          <Button
            type="button"
            disabled={count === 0 || upload.pending}
            onClick={() => {
              onAdd(chosen);
              onClose();
            }}
          >
            {count === 0
              ? t("library.add.none")
              : count === 1
                ? t("library.add.one")
                : t("library.add.many", { count })}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
