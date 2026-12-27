import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Switch } from "@orvistra/ui/ui/switch";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { directionOf } from "@orvistra/templates";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { errorKeyOf } from "@orvistra/api-client/form";
import type { PageEditorState } from "./use-page-editor";
import type { StoreSite } from "../../shared/site.service";
import { PAGE_DESCRIPTION_MAX, PAGE_TITLE_MAX } from "./page-settings.schema";
import { usePageSettings } from "./use-page-settings";
import { LANGUAGE_NAME } from "../../shared/template";

/** A page's settings, which apply at once, and taking a public page off the store. UI only; see usePageSettings. */
export function PageSettingsDialog({
  workspaceId,
  editor,
  site,
  onClose,
}: {
  workspaceId: string;
  editor: PageEditorState;
  site: StoreSite;
  onClose: () => void;
}) {
  const { t } = useT();
  const { status: page, publish } = editor;
  const unpublishing = publish.isPending && publish.variables === "draft";
  const { languages, defaultLanguage } = site.facts;
  const { form, submit, pending } = usePageSettings(workspaceId, page, defaultLanguage, (saved) => {
    editor.setStatus(saved);
    onClose();
  });
  const { errors } = form.formState;
  const named = (
    key: "pages.settings.title" | "pages.settings.description",
    language: "en" | "ar",
  ) => (languages.length > 1 ? `${t(key)} (${t(LANGUAGE_NAME[language])})` : t(key));
  const toggle = (name: "inMenu" | "listed") => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor={`page-${name}`} className="text-sm font-medium">
              {t(`pages.settings.${name}`)}
            </label>
            <Switch
              id={`page-${name}`}
              checked={field.value}
              onCheckedChange={field.onChange}
              aria-describedby={`page-${name}-note`}
            />
          </div>
          <p
            id={`page-${name}-note`}
            className={
              errors[name]
                ? "text-[13px] font-semibold text-error"
                : "text-[13px] text-muted-foreground"
            }
          >
            {t(errors[name] ? "pages.menu.full" : `pages.settings.${name}.hint`)}
          </p>
        </div>
      )}
    />
  );
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && !unpublishing && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("pages.settings.open")}</DialogTitle>
          <DialogDescription>{t("pages.settings.intro")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          {languages.map((language) => (
            <TextField
              key={language}
              id={`page-title-${language}`}
              label={named("pages.settings.title", language)}
              dir={directionOf(language)}
              lang={language}
              maxLength={PAGE_TITLE_MAX}
              error={errors.title?.[language]}
              {...form.register(`title.${language}`)}
            />
          ))}
          <TextField
            id="page-slug"
            label={t("pages.settings.slug")}
            hint={t(page.slugOpen ? "pages.settings.slug.hint" : "pages.slug.fixed")}
            dir="ltr"
            disabled={!page.slugOpen}
            error={errors.slug}
            {...form.register("slug")}
          />
          {languages.map((language) => (
            <Field
              key={language}
              id={`page-description-${language}`}
              label={named("pages.settings.description", language)}
              hint={t("pages.settings.description.hint")}
              error={errors.description?.[language]}
            >
              <Textarea
                {...fieldAria(`page-description-${language}`, {
                  hint: t("pages.settings.description.hint"),
                  error: errors.description?.[language],
                })}
                dir={directionOf(language)}
                lang={language}
                rows={2}
                maxLength={PAGE_DESCRIPTION_MAX}
                {...form.register(`description.${language}`)}
              />
            </Field>
          ))}
          {toggle("inMenu")}
          {toggle("listed")}
          {page.state !== "draft" && (
            <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
              {publish.isError && publish.variables === "draft" ? (
                <p role="alert" className="text-[13px] font-semibold text-error">
                  {t("pages.publish.failed")} {t(errorKeyOf(publish.error))}
                </p>
              ) : (
                <p className="text-[13px] text-muted-foreground">
                  {t("pages.settings.unpublish.hint")}
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={unpublishing}
                disabled={pending || publish.isPending}
                onClick={() => publish.mutate("draft", { onSuccess: onClose })}
              >
                {t("pages.unpublish")}
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending || unpublishing}
              onClick={onClose}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending} disabled={unpublishing}>
              {t("pages.settings.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
