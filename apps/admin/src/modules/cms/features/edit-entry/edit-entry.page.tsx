import { errorText } from "@/lib/error-text";
import { PageLoader } from "@orvistra/ui/app/loader";
import type { ContentKey } from "@orvistra/content/schemas";
import { FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { FormProvider } from "react-hook-form";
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
  const entry = useQuery(entryQuery(entryKey));

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        {back}
        <h1 className="font-display text-3xl font-semibold">{ENTRY_LABELS[entryKey]}</h1>
      </div>
      {entry.isPending && <PageLoader />}
      {entry.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(entry.error)}</AlertDescription>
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
  const { form, node, submit, publish, saving, publishing, dirty, canPublish } = useEditEntry(entryKey, entry);

  const status = dirty
    ? "Save your changes before you publish."
    : entry.hasUnpublishedChanges
      ? "This draft has changes that aren't live yet."
      : "The draft matches what is live.";

  return (
    <FormProvider {...form}>
      <form className="space-y-6" onSubmit={submit} noValidate>
        <ContentFields node={node} />
        <div className="sticky bottom-0 space-y-3 border-t border-border bg-background py-4">
          <FormError error={form.formState.errors.root} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              {entry.hasUnpublishedChanges && !dirty && <Badge variant="warn">Unpublished changes</Badge>}
              <span role="status">{status}</span>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="outline" loading={saving} disabled={!dirty}>
                Save draft
              </Button>
              <Button type="button" loading={publishing} disabled={!canPublish} onClick={publish}>
                Publish
              </Button>
            </div>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
