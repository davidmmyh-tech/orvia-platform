import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { ImagePlusIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { addFiles, type FileRejection, formatFileSize } from "../../lib/file-rules";
import { Button } from "../ui/button";

type AttachPictureProps = {
  /** The picture to send, or none. */
  value: File | null;
  onChange: (file: File | null) => void;
  /** MIME types it takes (`image/jpeg`, `image/*`). */
  accept: string[];
  /** Largest picture, in bytes. */
  maxSize: number;
  disabled?: boolean;
  id?: string;
};

/**
 * One picture to send with a line of a chat: a small "Add a picture" button, then the picture
 * shown with a remove button. For where a drop zone is too large (a chat's reply box). The
 * browser's chooser is opened by the button only and never shown. A picture dropped or pasted
 * elsewhere is checked with `addFiles` and handed to `onChange` by the caller.
 */
export function AttachPicture({ value, onChange, accept, maxSize, disabled, id }: AttachPictureProps) {
  const { t, locale } = useI18n<SharedKey>();
  const input = useRef<HTMLInputElement>(null);
  const [rejected, setRejected] = useState<FileRejection | null>(null);
  const preview = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const take = (files: File[]) => {
    const { files: kept, rejected: refused } = addFiles([], files.slice(0, 1), { accept, maxSize, maxFiles: 1 });
    setRejected(refused[0] ?? null);
    if (kept[0]) onChange(kept[0]);
  };

  const problem = rejected
    ? rejected.reason === "tooLarge"
      ? t("ui.dropzone.tooLarge", { name: rejected.file.name, size: formatFileSize(maxSize, locale) })
      : t("ui.dropzone.wrongType", { name: rejected.file.name })
    : null;

  return (
    <div id={id} className="flex min-w-0 flex-wrap items-center gap-2">
      {value && preview ? (
        <span className="flex min-w-0 items-center gap-2">
          <img src={preview} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg border object-cover" />
          <span className="min-w-0 truncate text-sm">{value.name}</span>
          <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={t("ui.dropzone.remove", { name: value.name })} onClick={() => onChange(null)}>
            <XIcon aria-hidden />
          </Button>
        </span>
      ) : (
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
          <ImagePlusIcon aria-hidden />
          {t("ui.attach.add")}
        </Button>
      )}
      {problem && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {problem}
        </p>
      )}
      {/* The browser's file chooser, opened by the button only: never shown. */}
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        accept={accept.join(",")}
        disabled={disabled}
        onChange={(event) => {
          take(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
    </div>
  );
}
