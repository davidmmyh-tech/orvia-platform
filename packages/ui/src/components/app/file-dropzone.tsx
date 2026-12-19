import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { FileIcon, UploadIcon, XIcon } from "lucide-react";
import { type ComponentProps, type DragEvent, useId, useRef, useState } from "react";
import { addFiles, type FileRejection, type FileRules, formatFileSize } from "../../lib/file-rules";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

type FileDropzoneProps = FileRules & {
  /** The chosen files. */
  value: File[];
  onChange: (files: File[]) => void;
  onBlur?: () => void;
  disabled?: boolean;
} & Pick<ComponentProps<"div">, "id" | "aria-invalid" | "aria-describedby" | "className">;

/**
 * Files, dropped onto the zone or chosen with "browse". Never a bare `<input type="file">`.
 * Checks type, size and count here, and lists the chosen files with a remove button each.
 * `maxFiles={1}` for one file. With React Hook Form, use it through `<Controller>`.
 */
export function FileDropzone({
  value,
  onChange,
  onBlur,
  accept,
  maxSize,
  maxFiles,
  disabled,
  id,
  className,
  ...aria
}: FileDropzoneProps) {
  const { t, locale } = useI18n<SharedKey>();
  const input = useRef<HTMLInputElement>(null);
  const errorsId = useId();
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState<FileRejection[]>([]);
  const size = maxSize === undefined ? undefined : formatFileSize(maxSize, locale);
  const full = maxFiles !== undefined && value.length >= maxFiles;

  const take = (incoming: File[]) => {
    if (disabled || !incoming.length) return;
    const result = addFiles(value, incoming, { accept, maxSize, maxFiles });
    setRejected(result.rejected);
    if (result.files.length !== value.length) onChange(result.files);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    take(Array.from(event.dataTransfer.files));
    onBlur?.();
  };

  const rejection = (r: FileRejection) =>
    r.reason === "tooLarge"
      ? t("ui.dropzone.tooLarge", { name: r.file.name, size: size ?? "" })
      : r.reason === "wrongType"
        ? t("ui.dropzone.wrongType", { name: r.file.name })
        : t("ui.dropzone.tooMany", { count: maxFiles ?? 0 });

  const hint =
    maxFiles === 1
      ? size && t("ui.dropzone.hintOne", { size })
      : maxFiles !== undefined && size
        ? t("ui.dropzone.hintMany", { count: maxFiles, size })
        : undefined;

  return (
    <div className={cn("space-y-3", className)}>
      {!full && (
        <div
          id={id}
          data-dragging={dragging || undefined}
          aria-disabled={disabled || undefined}
          {...aria}
          aria-describedby={
            [aria["aria-describedby"], rejected.length ? errorsId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onDragEnter={(event) => {
            event.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = disabled ? "none" : "copy";
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null))
              setDragging(false);
          }}
          onDrop={onDrop}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-input px-6 py-8 text-center text-sm transition-colors",
            "data-[dragging]:border-primary data-[dragging]:bg-accent aria-invalid:border-destructive",
            disabled && "pointer-events-none opacity-50",
          )}
        >
          <UploadIcon className="size-6 text-muted-foreground" aria-hidden />
          <p>
            {t("ui.dropzone.prompt")}{" "}
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              disabled={disabled}
              onClick={() => input.current?.click()}
            >
              {t("ui.dropzone.browse")}
            </Button>
          </p>
          {hint && <p className="text-muted-foreground">{hint}</p>}
          {/* The browser's file chooser, opened by "browse" only: never shown. */}
          <input
            ref={input}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            multiple={maxFiles !== 1}
            accept={accept?.join(",")}
            disabled={disabled}
            onChange={(event) => {
              take(Array.from(event.target.files ?? []));
              event.target.value = "";
              onBlur?.();
            }}
          />
        </div>
      )}

      {rejected.length > 0 && (
        <ul id={errorsId} role="alert" className="space-y-1 text-[13px] font-semibold text-error">
          {rejected.map((r, i) => (
            <li key={`${r.file.name}-${i}`}>{rejection(r)}</li>
          ))}
        </ul>
      )}

      {value.length > 0 && (
        <ul className="space-y-2">
          {value.map((file, i) => (
            <li
              key={`${file.name}-${file.size}-${i}`}
              className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm"
            >
              <FileIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate" dir="auto">
                {file.name}
              </span>
              <span className="text-muted-foreground">{formatFileSize(file.size, locale)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                disabled={disabled}
                aria-label={t("ui.dropzone.remove", { name: file.name })}
                onClick={() => {
                  setRejected([]);
                  onChange(value.filter((_, j) => j !== i));
                }}
              >
                <XIcon className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
