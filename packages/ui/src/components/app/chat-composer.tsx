import type { SharedKey } from "@orvistra/i18n";
import { useI18n } from "@orvistra/i18n/react";
import { type ClipboardEvent, type DragEvent, type FormEvent, type ReactNode, useState } from "react";
import { addFiles } from "../../lib/file-rules";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { AttachPicture } from "./attach-picture";

/** What a picture in a chat may be: as the API takes it (JPEG, PNG or WebP, up to 10 MB). */
export const CHAT_PICTURE = { accept: ["image/jpeg", "image/png", "image/webp"], maxSize: 10 * 1024 * 1024 };

export type ComposedLine = { body: string; picture: File | null };

/**
 * The box a chat's next line is written in: words where Enter sends and Shift+Enter breaks the
 * line, and a picture by its button, dropped on the box or pasted. A store's chat and the Help
 * panel in the dashboard, support in the admin. It clears once `onSend` resolves and keeps what
 * was written when it fails; the app says why in `error`, in a place kept for it so nothing moves.
 */
export function ChatComposer({
  id,
  onSend,
  pending,
  error,
  maxLength,
  label,
  sendLabel,
  extra,
}: {
  id: string;
  /** Sends the line; resolving clears the box. */
  onSend: (line: ComposedLine) => Promise<unknown>;
  pending: boolean;
  /** Why the last send failed, already in the reader's words. */
  error?: string | null;
  maxLength: number;
  label?: string;
  sendLabel?: string;
  /** Anything beside the picture button (staff's "Note" switch). */
  extra?: ReactNode;
}) {
  const { t } = useI18n<SharedKey>();
  const [text, setText] = useState("");
  const [picture, setPicture] = useState<File | null>(null);
  const [empty, setEmpty] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!text.trim() && !picture) return setEmpty(true);
    setEmpty(false);
    onSend({ body: text, picture }).then(
      () => {
        setText("");
        setPicture(null);
      },
      // The app shows why; what was written stays.
      () => undefined,
    );
  }

  const takeOne = (files: File[]) => {
    const kept = addFiles([], files.slice(0, 1), { ...CHAT_PICTURE, maxFiles: 1 }).files[0];
    if (kept) setPicture(kept);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    takeOne(Array.from(event.dataTransfer.files));
  };
  const onPaste = (event: ClipboardEvent) => {
    const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
    if (files.length) {
      event.preventDefault();
      takeOne(files);
    }
  };

  const problemId = `${id}-problem`;
  return (
    <form onSubmit={submit} onPaste={onPaste} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} noValidate className="space-y-2">
      <Label htmlFor={id} className="sr-only">
        {label ?? t("ui.compose.label")}
      </Label>
      <Textarea
        id={id}
        rows={2}
        maxLength={maxLength}
        value={text}
        dir="auto"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        aria-invalid={empty || undefined}
        aria-describedby={problemId}
        placeholder={label ?? t("ui.compose.label")}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <AttachPicture id={`${id}-picture`} value={picture} onChange={setPicture} accept={CHAT_PICTURE.accept} maxSize={CHAT_PICTURE.maxSize} disabled={pending} />
          {extra}
        </div>
        <Button type="submit" loading={pending}>
          {sendLabel ?? t("ui.compose.send")}
        </Button>
      </div>
      {/* Kept for a problem, so one appearing moves nothing. */}
      <p id={problemId} role="alert" className="min-h-5 text-[13px] font-semibold text-error">
        {empty ? t("ui.compose.empty") : (error ?? "")}
      </p>
    </form>
  );
}
