import { errorKeyOf } from "@orvistra/api-client/form";
import { FileDropzone } from "@orvistra/ui/app/file-dropzone";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { cn } from "@orvistra/ui/lib/utils";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { fileUrl, type UploadFields, type WorkspaceFile } from "./brand.service";
import { ACCEPTED_TYPES, MAX_PHOTOS_AT_ONCE, MAX_UPLOAD_BYTES } from "@/lib/files/upload-rules";
import { useKeepFile, useRemoveFile, useUpload } from "./use-files";

/** The pieces the brand page and the files page share. UI only; see use-files. */

/** A file's picture, read from the API by the browser. `name` is what a screen reader hears. */
export function FilePicture({
  workspaceId,
  file,
  name,
  className,
}: {
  workspaceId: string;
  file: WorkspaceFile;
  name: string;
  className?: string;
}) {
  return (
    <img
      src={fileUrl(workspaceId, file)}
      alt={name}
      loading="lazy"
      decoding="async"
      className={cn("object-contain", className)}
    />
  );
}

/**
 * Where files are dropped. They are sent at once: nothing waits in the zone. Type and size are
 * checked by the zone, the space left by `useUpload`, each with its reason shown.
 */
export function UploadZone({
  id,
  workspaceId,
  leftBytes,
  fields,
  labelledBy,
  onDone,
}: {
  id: string;
  workspaceId: string;
  leftBytes: number | null;
  fields: UploadFields;
  /** The id of the text that names what is uploaded here. */
  labelledBy: string;
  onDone?: () => void;
}) {
  const { t } = useT();
  const { send, pending, error, noSpace } = useUpload(workspaceId, leftBytes);
  const hintId = `${id}-types`;
  return (
    <div className="space-y-2" role="group" aria-labelledby={labelledBy}>
      <FileDropzone
        id={id}
        value={[]}
        onChange={(files) => send(files, fields, onDone)}
        accept={ACCEPTED_TYPES[fields.kind]}
        maxSize={MAX_UPLOAD_BYTES}
        maxFiles={fields.kind === "logo" ? 1 : MAX_PHOTOS_AT_ONCE}
        disabled={pending}
        aria-describedby={hintId}
      />
      <p id={hintId} className="text-[13px] text-muted-foreground">
        {t(fields.kind === "logo" ? "brand.logo.types" : "brand.photos.types")}
      </p>
      {pending && (
        <p role="status" className="text-[13px] font-semibold">
          {t("brand.upload.sending")}
        </p>
      )}
      {noSpace && (
        <Alert variant="destructive">
          <AlertDescription>{t("brand.upload.noSpace")}</AlertDescription>
        </Alert>
      )}
      {error != null && !noSpace && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/**
 * Saving a file the team made, which is deleted on its day otherwise. A refusal (no room in
 * storage) shows under the button; the file stays until its day.
 */
export function KeepFileButton({ workspaceId, file, name }: { workspaceId: string; file: WorkspaceFile; name: string }) {
  const { t } = useT();
  const keep = useKeepFile(workspaceId);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" loading={keep.isPending} aria-label={t("brand.files.keep.label", { name })} onClick={() => keep.mutate(file.id)}>
        {t("brand.files.keep")}
      </Button>
      {keep.error != null && (
        <p role="alert" className="max-w-64 text-end text-[13px] font-semibold text-error">
          {t(errorKeyOf(keep.error))}
        </p>
      )}
    </div>
  );
}

/** Removing a file: says it is for good, then waits for the API. */
export function RemoveFileDialog({
  workspaceId,
  file,
  name,
  disabled,
}: {
  workspaceId: string;
  file: WorkspaceFile;
  name: string;
  disabled?: boolean;
}) {
  const { t } = useT();
  const remove = useRemoveFile(workspaceId);
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && remove.isPending) return;
    if (next) remove.reset();
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled} aria-label={t("brand.files.remove.label", { name })}>
          {t("brand.remove")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("brand.files.remove.title")}</DialogTitle>
          <DialogDescription>{t("brand.files.remove.body", { name })}</DialogDescription>
        </DialogHeader>
        {remove.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(remove.error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("brand.cancel")}
          </Button>
          <Button
            variant="destructive"
            loading={remove.isPending}
            onClick={() => remove.mutate(file.id, { onSuccess: () => setOpen(false) })}
          >
            {t("brand.files.remove.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Previous and next, for a list in pages. Hidden while everything fits on one. */
export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const { t } = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="flex flex-wrap items-center gap-3" aria-label={t("brand.files.page", { page, pages })}>
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t("brand.files.previous")}
      </Button>
      <span className="text-[13px] text-muted-foreground">{t("brand.files.page", { page, pages })}</span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t("brand.files.next")}
      </Button>
    </nav>
  );
}
