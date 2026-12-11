import { PageLoader } from "@orvia/ui/app/loader";
import type { ContentKey } from "@orvia/content/schemas";
import { FormError } from "@orvia/ui/app/form-field";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { FormProvider } from "react-hook-form";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
import { ENTRY_LABELS } from "../../shared/cms-labels";
import { entryQuery } from "../../shared/cms-queries";
import type { ContentEntry } from "../../shared/cms.service";
import { ContentFields } from "./content-fields";
import { useEditEntry } from "./use-edit-entry";

type Props = {
  entryKey: ContentKey;
  /** Link back to the list. */
  back: ReactNode;
  /** Shown beside the form, e.g. the version history. */
  aside?: ReactNode;
};

/** Edits one entry, English and Arabic side by side. UI only; see useEditEntry. */
export function EditEntryPage({ entryKey, back, aside }: Props) {
  const { t } = useT();
  const entry = useQuery(entryQuery(entryKey));

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        {back}
        <h1 className="font-display text-3xl font-semibold">{t(ENTRY_LABELS[entryKey])}</h1>
      </div>
      {entry.isPending && <PageLoader />}
      {entry.isError && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(entry.error))}</AlertDescription>
        </Alert>
      )}
      {entry.data && (
        <div className="space-y-6">
          {/* The version history sits at the top, full width; the form follows. */}
          {aside && <aside className="space-y-6">{aside}</aside>}
          {/* A new form for each saved draft: saving or rolling back starts from what the API stored. */}
          <EntryForm key={entry.data.draftVersion} entryKey={entryKey} entry={entry.data} />
        </div>
      )}
    </section>
  );
}

function EntryForm({ entryKey, entry }: { entryKey: ContentKey; entry: ContentEntry }) {
  const { t } = useT();
  const { form, node, submit, publish, saving, publishing, dirty, canPublish } = useEditEntry(entryKey, entry);

  const status = dirty
    ? t("cms.editor.saveFirst")
    : entry.hasUnpublishedChanges
      ? t("cms.editor.readyToPublish")
      : t("cms.editor.upToDate");

  return (
    <FormProvider {...form}>
      <form className="space-y-6" onSubmit={submit} noValidate>
        <ContentFields node={node} />
        <div className="sticky bottom-0 space-y-3 border-t border-border bg-background py-4">
          <FormError error={form.formState.errors.root} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {entry.hasUnpublishedChanges && !dirty && <Badge variant="warn">{t("cms.status.unpublished")}</Badge>}
              <span role="status">{status}</span>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="outline" loading={saving} disabled={!dirty}>
                {t("cms.editor.save")}
              </Button>
              <Button type="button" loading={publishing} disabled={!canPublish} onClick={publish}>
                {t("cms.editor.publish")}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
