import { CountryPicker } from "@orvistra/ui/app/country-picker";
import { Field, fieldAria, FormError, useFormMessage } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { Store, StoreLanguage } from "../../shared/site.service";
import { STORE_LANGUAGES } from "./store.schema";
import { useStoreForm } from "./use-store";

/** A store language's name in the page's language (the shared `common.*` names are each in its own, for the switch). */
const LANGUAGE_NAME = { en: "site.language.en", ar: "site.language.ar" } as const satisfies Record<StoreLanguage, string>;

/**
 * The store's address, country and languages. `onClose` is given once the store is set up: the
 * form then has Cancel, and closes after saving. UI only; see useStoreForm.
 */
export function StoreForm({ workspaceId, store, onClose }: { workspaceId: string; store: Store; onClose?: () => void }) {
  const { t, locale } = useT();
  const { form, submit, pending, slugAnswer, setLanguage } = useStoreForm(workspaceId, store, locale, () => onClose?.());
  const { errors } = form.formState;
  const languages = form.watch("languages");

  // What the API says about the address shows in the hint's place; a form error comes first.
  const slugError = errors.slug ?? (slugAnswer.kind === "problem" ? { message: `site.slug.${slugAnswer.problem}` } : undefined);
  const slugHint = slugAnswer.kind === "checking" ? t("site.slug.checking") : slugAnswer.kind === "free" ? t("site.slug.free") : t("site.form.slugHint");
  const languagesError = useFormMessage(errors.languages);
  // A store's addresses follow its main language: said before it is changed, in the hint's place.
  const mainLanguage = form.watch("defaultLanguage");
  const mainLanguageHint = store.setUp && store.defaultLanguage && mainLanguage !== store.defaultLanguage ? t("site.form.defaultLanguageChange", { language: t(LANGUAGE_NAME[mainLanguage]) }) : t("site.form.defaultLanguageHint");

  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <Field id="store-slug" label={t("site.form.slug")} hint={slugHint} error={slugError}>
        <div className="flex items-center gap-2" dir="ltr">
          <Input {...fieldAria("store-slug", { hint: slugHint, error: slugError })} autoComplete="off" autoCapitalize="none" spellCheck={false} className="max-w-xs" {...form.register("slug")} />
          {store.domain && <span className="text-[15px] text-muted-foreground">.{store.domain}</span>}
        </div>
      </Field>
      {store.setUp && <p className="text-[13px] text-muted-foreground">{t("site.form.slugChange", { days: store.slugHoldDays })}</p>}

      <Controller
        control={form.control}
        name="country"
        render={({ field }) => (
          <Field id="store-country" label={t("site.form.country")} hint={t("site.form.countryHint")} error={errors.country}>
            <CountryPicker
              {...fieldAria("store-country", { hint: t("site.form.countryHint"), error: errors.country })}
              value={field.value}
              onChange={field.onChange}
              placeholder={t("site.form.countryPlaceholder")}
              className="max-w-xs"
            />
          </Field>
        )}
      />

      <fieldset className="space-y-1" aria-describedby={languagesError ? "store-languages-error" : undefined} aria-invalid={languagesError ? true : undefined}>
        <legend className="mb-1.5 text-sm font-medium">{t("site.form.languages")}</legend>
        {STORE_LANGUAGES.map((language) => (
          <div key={language} className="flex min-h-11 items-center gap-2.5">
            <Checkbox id={`store-language-${language}`} checked={languages.includes(language)} onCheckedChange={(checked) => setLanguage(language, checked === true)} />
            <Label htmlFor={`store-language-${language}`} className="text-[15px] font-normal">
              {t(LANGUAGE_NAME[language])}
            </Label>
          </div>
        ))}
        {/* The line keeps its place, so an error moves nothing under it. */}
        <p id="store-languages-error" className="min-h-5 text-[13px] font-semibold text-error">
          {languagesError}
        </p>
      </fieldset>

      <Controller
        control={form.control}
        name="defaultLanguage"
        render={({ field }) => (
          <Field id="store-default-language" label={t("site.form.defaultLanguage")} hint={mainLanguageHint} error={errors.defaultLanguage}>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger {...fieldAria("store-default-language", { hint: mainLanguageHint, error: errors.defaultLanguage })} className="w-full max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STORE_LANGUAGES.filter((language) => languages.includes(language) || language === field.value).map((language) => (
                  <SelectItem key={language} value={language}>
                    {t(LANGUAGE_NAME[language])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      />

      <FormError error={errors.root} />
      <div className="flex items-center gap-3">
        <Button type="submit" loading={pending}>
          {t("site.form.save")}
        </Button>
        {onClose && (
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
            {t("site.form.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}
