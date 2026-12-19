import { Field, fieldAria } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useState } from "react";
import { FileLibraryDialog } from "@/lib/files/file-library.dialog";
import { PictureTile } from "@/lib/files/picture-tile";
import { useT } from "@/lib/i18n";
import { ChangeError } from "../../shared/parts";
import { DRAFTS_PER_REQUEST, type EntryValues, MAX_PICTURES, PICTURES_READ, wordsLine } from "./drafts.schema";
import { useAskDrafts, useEntryForm } from "./use-drafts";

/**
 * Asking the Store manager (commerce/store-manager.md): for new products, up to five entries, each
 * a summary row edited one at a time; for a product that exists, one entry. Each entry is the
 * person's words and pictures. UI only; see useAskDrafts.
 */
export function AskDraftsDialog({ workspaceId, productId, leftBytes, open, onOpenChange }: { workspaceId: string; productId?: string; leftBytes: number | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useT();
  const ask = useAskDrafts(workspaceId, productId, () => onOpenChange(false));
  const one = productId !== undefined;
  return (
    <Dialog open={open} onOpenChange={(next) => (next || !ask.isPending) && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(one ? "catalog.draft.ask.title.product" : "catalog.draft.ask.title")}</DialogTitle>
          <DialogDescription>{t(one ? "catalog.draft.ask.description.product" : "catalog.draft.ask.description", { max: DRAFTS_PER_REQUEST })}</DialogDescription>
        </DialogHeader>
        {one ? (
          <EntryForm workspaceId={workspaceId} leftBytes={leftBytes} forProduct submitLabel={t("catalog.draft.ask.submit")} pending={ask.isPending} error={ask.error} onDone={(entry) => ask.mutate([entry])} onCancel={() => onOpenChange(false)} />
        ) : (
          <Entries workspaceId={workspaceId} leftBytes={leftBytes} pending={ask.isPending} error={ask.error} onSend={(entries) => ask.mutate(entries)} onCancel={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The products of one request: a row each, one open at a time. A new one opens at once; Cancel on it takes it away. */
function Entries({ workspaceId, leftBytes, pending, error, onSend, onCancel }: { workspaceId: string; leftBytes: number | null; pending: boolean; error: unknown; onSend: (entries: EntryValues[]) => void; onCancel: () => void }) {
  const { t } = useT();
  const [entries, setEntries] = useState<EntryValues[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>("new");
  const done = (entry: EntryValues) => {
    setEntries(editing === "new" ? [...entries, entry] : entries.map((one, at) => (at === editing ? entry : one)));
    setEditing(null);
  };
  return (
    <div className="space-y-4">
      {entries.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {entries.map((entry, at) => {
            const name = t("catalog.draft.ask.entry", { n: at + 1 });
            return (
              <li key={at} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {wordsLine(entry.words) || t("catalog.draft.picturesOnly")}
                    {entry.fileIds.length > 0 && ` · ${t("catalog.draft.ask.pictureCount", { count: entry.fileIds.length })}`}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" disabled={pending || editing !== null} aria-label={t("catalog.editNamed", { name })} onClick={() => setEditing(at)}>
                    {t("catalog.edit")}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={pending || editing !== null} aria-label={t("catalog.removeNamed", { name })} onClick={() => setEntries(entries.filter((_, index) => index !== at))}>
                    {t("catalog.remove")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing !== null ? (
        <EntryForm
          key={String(editing)}
          workspaceId={workspaceId}
          leftBytes={leftBytes}
          forProduct={false}
          entry={editing === "new" ? undefined : entries[editing]}
          title={t("catalog.draft.ask.entry", { n: editing === "new" ? entries.length + 1 : editing + 1 })}
          submitLabel={t("catalog.done")}
          pending={false}
          error={null}
          onDone={done}
          onCancel={entries.length === 0 ? onCancel : () => setEditing(null)}
        />
      ) : (
        <>
          <Button type="button" variant="outline" size="sm" disabled={pending || entries.length >= DRAFTS_PER_REQUEST} onClick={() => setEditing("new")}>
            {t("catalog.draft.ask.another")}
          </Button>
          <ChangeError error={error} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
              {t("common.cancel")}
            </Button>
            <Button type="button" loading={pending} disabled={entries.length === 0} onClick={() => onSend(entries)}>
              {t("catalog.draft.ask.submit")}
            </Button>
          </DialogFooter>
        </>
      )}
    </div>
  );
}

function EntryForm({
  workspaceId,
  leftBytes,
  forProduct,
  entry,
  title,
  submitLabel,
  pending,
  error,
  onDone,
  onCancel,
}: {
  workspaceId: string;
  leftBytes: number | null;
  forProduct: boolean;
  entry?: EntryValues;
  title?: string;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onDone: (entry: EntryValues) => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const form = useEntryForm(forProduct, entry);
  const [choosing, setChoosing] = useState(false);
  const fileIds = form.watch("fileIds");
  const { errors } = form.formState;
  const hint = t("catalog.draft.ask.words.hint");
  return (
    <>
      <form className="space-y-4" onSubmit={form.handleSubmit(onDone)} noValidate>
        {title && <h3 className="font-semibold">{title}</h3>}
        <Field id="draft-words" label={t("catalog.draft.ask.words")} hint={hint} error={errors.words}>
          <Textarea {...fieldAria("draft-words", { hint, error: errors.words })} rows={4} {...form.register("words")} />
        </Field>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("catalog.draft.ask.pictures")}</p>
          <p className="text-sm text-muted-foreground">{t("catalog.draft.ask.pictures.hint", { read: PICTURES_READ })}</p>
          <div className="flex flex-wrap items-center gap-3">
            {fileIds.map((fileId, at) => (
              <PictureTile key={fileId} workspaceId={workspaceId} fileId={fileId} name={t("catalog.pictures.nth", { n: at + 1 })} className="size-20" onRemove={pending ? undefined : () => form.setValue("fileIds", fileIds.filter((id) => id !== fileId))} />
            ))}
            <Button type="button" variant="outline" size="sm" disabled={pending || fileIds.length >= MAX_PICTURES} onClick={() => setChoosing(true)}>
              {t("catalog.pictures.add")}
            </Button>
          </div>
        </div>
        <ChangeError error={error} />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" loading={pending}>
            {submitLabel}
          </Button>
        </DialogFooter>
      </form>
      {/* Outside the form: what is submitted in the picker is not this entry. */}
      <FileLibraryDialog open={choosing} onOpenChange={setChoosing} workspaceId={workspaceId} max={MAX_PICTURES - fileIds.length} alreadyAdded={fileIds} leftBytes={leftBytes} onAdd={(files) => form.setValue("fileIds", [...fileIds, ...files.map((file) => file.id)])} />
    </>
  );
}
