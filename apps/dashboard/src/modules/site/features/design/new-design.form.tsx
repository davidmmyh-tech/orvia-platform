import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { DESIGN_PAGES, NOTES_MAX } from "./design-request.schema";
import { ReferenceList } from "./reference-list";
import { useNewDesignRequest } from "./use-design";

/** The request: the pages that matter most, notes and references. UI only; see useNewDesignRequest. */
export function NewDesignForm({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const { form, submit, pending } = useNewDesignRequest(workspaceId);
  const { errors } = form.formState;
  return (
    <form className="space-y-6 rounded-2xl border bg-card p-6" onSubmit={submit} noValidate>
      <h2 className="text-lg font-semibold">{t("design.form.title")}</h2>
      <fieldset className="space-y-3" aria-describedby="design-pages-hint">
        <legend className="text-sm font-medium">{t("design.form.pages")}</legend>
        <p id="design-pages-hint" className="text-[13px] text-muted-foreground">
          {t("design.form.pages.hint")}
        </p>
        <Controller
          control={form.control}
          name="pages"
          render={({ field }) => (
            <div className="grid gap-2 sm:grid-cols-2">
              {DESIGN_PAGES.map((page) => {
                const checked = field.value.includes(page);
                return (
                  <div key={page} className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      id={`design-page-${page}`}
                      checked={checked}
                      onCheckedChange={(on) =>
                        field.onChange(
                          on ? [...field.value, page] : field.value.filter((p) => p !== page),
                        )
                      }
                    />
                    <Label htmlFor={`design-page-${page}`}>{t(`design.page.${page}`)}</Label>
                  </div>
                );
              })}
            </div>
          )}
        />
      </fieldset>
      <Field
        id="design-notes"
        label={t("design.form.notes")}
        hint={t("design.form.notes.hint")}
        error={errors.notes}
      >
        <Textarea
          {...fieldAria("design-notes", { hint: t("design.form.notes.hint"), error: errors.notes })}
          id="design-notes"
          dir="auto"
          rows={4}
          maxLength={NOTES_MAX}
          {...form.register("notes")}
        />
      </Field>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t("design.form.references")}</legend>
        <p className="text-[13px] text-muted-foreground">{t("design.form.references.hint")}</p>
        <ReferenceList form={form} idPrefix="design" />
      </fieldset>
      <FormError error={errors.root} />
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          {t("design.form.send")}
        </Button>
      </div>
    </form>
  );
}
