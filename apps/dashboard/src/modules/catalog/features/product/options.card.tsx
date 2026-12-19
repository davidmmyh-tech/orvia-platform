import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { X } from "lucide-react";
import { useState } from "react";
import { useFieldArray } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Product, ProductOption, StoreLanguage } from "../../shared/catalog.service";
import { ChangeError, GroupError, Part } from "../../shared/parts";
import { MAX_OPTIONS, MAX_VALUES, type OptionValues } from "./product.schema";
import { useOptionForm, useOptions } from "./use-product";

/**
 * A product's options (colour, size): what a shopper chooses between. A row per option, one
 * opened at a time; saving one sends the whole set, and the API keeps every variant and stock
 * number it can. UI only; see useOptions.
 */
export function OptionsCard({ workspaceId, product, languages, locked }: { workspaceId: string; product: Product; languages: readonly StoreLanguage[]; locked: boolean }) {
  const { t, locale } = useT();
  const { open, setOpen, save } = useOptions(workspaceId, product);
  const { options } = product;
  const busy = save.isPending;

  return (
    <Part
      id="product-options"
      title={t("catalog.options.title")}
      intro={t("catalog.options.intro", { max: MAX_OPTIONS })}
      action={
        !locked && (
          <Button variant="outline" size="sm" disabled={options.length >= MAX_OPTIONS || busy} onClick={() => setOpen(options.length)}>
            {t("catalog.options.add")}
          </Button>
        )
      }
    >
      {options.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.options.empty")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {options.map((option, at) => {
            const name = localText(option.name, locale);
            return (
              <li key={option.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{name}</p>
                  <p className="text-sm text-muted-foreground">{new Intl.ListFormat(locale, { type: "conjunction" }).format(option.values.map((value) => localText(value.label, locale)))}</p>
                </div>
                {!locked && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={busy} aria-label={t("catalog.editNamed", { name })} onClick={() => setOpen(at)}>
                      {t("catalog.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" disabled={busy} aria-label={t("catalog.removeNamed", { name })} onClick={() => save.mutate({ at, edited: null, all: false })}>
                      {t("catalog.remove")}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {/* A refusal of a removal shows here; one of an edit shows in its dialog. */}
      <ChangeError error={open === null ? save.error : null} />
      <Dialog open={open !== null} onOpenChange={(next) => !next && !busy && setOpen(null)}>
        <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t(open !== null && open < options.length ? "catalog.options.edit" : "catalog.options.new")}</DialogTitle>
            <DialogDescription>{t("catalog.options.dialog")}</DialogDescription>
          </DialogHeader>
          {open !== null && (
            <OptionForm
              key={open}
              option={options[open]}
              languages={languages}
              // A product with options already has its combinations chosen: new ones are added by hand unless asked.
              offerAll={options.length > 0}
              pending={busy}
              error={save.error}
              onCancel={() => setOpen(null)}
              onDone={(edited, all) => save.mutate({ at: open, edited, all })}
            />
          )}
        </DialogContent>
      </Dialog>
    </Part>
  );
}

function OptionForm({
  option,
  languages,
  offerAll,
  pending,
  error,
  onCancel,
  onDone,
}: {
  option: ProductOption | undefined;
  languages: readonly StoreLanguage[];
  offerAll: boolean;
  pending: boolean;
  error: unknown;
  onCancel: () => void;
  onDone: (edited: OptionValues, all: boolean) => void;
}) {
  const { t } = useT();
  const form = useOptionForm(option);
  const values = useFieldArray({ control: form.control, name: "values" });
  const [all, setAll] = useState(!offerAll);
  const { errors } = form.formState;

  return (
    <form className="flex min-h-0 flex-col gap-4" onSubmit={form.handleSubmit((edited) => onDone(edited, all))} noValidate>
      <div className="relative min-h-0 space-y-4 overflow-y-auto pe-1">
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium">{t("catalog.options.name")}</legend>
          <div className="flex flex-wrap gap-2">
            {languages.map((language) => (
              <Input key={language} aria-label={t(`catalog.options.name.${language}`)} placeholder={t(`catalog.language.${language}`)} dir={language === "ar" ? "rtl" : "ltr"} className="w-48" autoComplete="off" {...form.register(`name.${language}`)} />
            ))}
          </div>
          <GroupError error={errors.name?.root ?? errors.name?.en ?? errors.name?.ar} />
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium">{t("catalog.options.values")}</legend>
          <ul className="space-y-2">
            {values.fields.map((value, at) => (
              <li key={value.id} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {languages.map((language) => (
                    <Input key={language} aria-label={t(`catalog.options.value.${language}`, { n: at + 1 })} placeholder={t(`catalog.language.${language}`)} dir={language === "ar" ? "rtl" : "ltr"} className="w-48" autoComplete="off" {...form.register(`values.${at}.label.${language}`)} />
                  ))}
                  <Button type="button" variant="ghost" size="icon-sm" disabled={values.fields.length === 1} aria-label={t("catalog.options.value.remove", { n: at + 1 })} onClick={() => values.remove(at)}>
                    <X aria-hidden />
                  </Button>
                </div>
                <GroupError error={errors.values?.[at]?.label?.root ?? errors.values?.[at]?.label?.en ?? errors.values?.[at]?.label?.ar} />
              </li>
            ))}
          </ul>
          <GroupError error={errors.values?.root ?? (errors.values as { message?: string } | undefined)} />
          <Button type="button" variant="outline" size="sm" disabled={values.fields.length >= MAX_VALUES} onClick={() => values.append({ label: { en: "", ar: "" } })}>
            {t("catalog.options.value.add")}
          </Button>
        </fieldset>

        {offerAll && (
          <div className="flex min-h-11 items-center gap-2.5">
            <Checkbox id="option-all" checked={all} onCheckedChange={(checked) => setAll(checked === true)} />
            <Label htmlFor="option-all" className="text-[15px] font-normal">
              {t("catalog.options.all")}
            </Label>
          </div>
        )}
      </div>
      <ChangeError error={error} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("catalog.done")}
        </Button>
      </DialogFooter>
    </form>
  );
}
