import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Product, StoreLanguage } from "../../shared/catalog.service";
import { Fact, GroupError, Part } from "../../shared/parts";
import { useDetailsForm } from "./use-product";

/**
 * A product's title, description, address and whether it is shown first: a locked summary until
 * Edit, then one form. UI only; see useDetailsForm.
 */
export function DetailsCard({ workspaceId, product, languages, locked, open, onOpen }: { workspaceId: string; product: Product; languages: readonly StoreLanguage[]; locked: boolean; open: boolean; onOpen: (open: boolean) => void }) {
  const { t, locale } = useT();
  return (
    <Part
      id="product-details"
      title={t("catalog.details.title")}
      action={
        !open &&
        !locked && (
          <Button variant="outline" size="sm" onClick={() => onOpen(true)}>
            {t("catalog.edit")}
          </Button>
        )
      }
    >
      {open ? (
        <DetailsForm workspaceId={workspaceId} product={product} languages={languages} onClose={() => onOpen(false)} />
      ) : (
        <dl className="divide-y divide-border">
          {languages.map((language) => (
            <Fact key={language} label={t(`catalog.field.title.${language}`)}>
              <bdi>{product.title[language] || t("catalog.none")}</bdi>
            </Fact>
          ))}
          <Fact label={t("catalog.field.description")}>
            <span className="line-clamp-2 whitespace-pre-line">{localText(product.description, locale) || t("catalog.none")}</span>
          </Fact>
          <Fact label={t("catalog.field.slug")}>
            <bdi dir="ltr">{product.slug}</bdi>
          </Fact>
          <Fact label={t("catalog.field.featured")}>{t(product.featured ? "catalog.yes" : "catalog.no")}</Fact>
        </dl>
      )}
    </Part>
  );
}

function DetailsForm({ workspaceId, product, languages, onClose }: { workspaceId: string; product: Product; languages: readonly StoreLanguage[]; onClose: () => void }) {
  const { t } = useT();
  const { form, submit, pending } = useDetailsForm(workspaceId, product, onClose);
  const { errors } = form.formState;
  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      {languages.map((language) => (
        <TextField key={language} id={`product-title-${language}`} label={t(`catalog.field.title.${language}`)} dir={language === "ar" ? "rtl" : "ltr"} autoComplete="off" error={errors.title?.[language]} {...form.register(`title.${language}`)} />
      ))}
      <GroupError error={errors.title?.root} />
      {languages.map((language) => (
        <Field key={language} id={`product-description-${language}`} label={t(`catalog.field.description.${language}`)} error={errors.description?.[language]}>
          <Textarea {...fieldAria(`product-description-${language}`, { error: errors.description?.[language] })} rows={4} dir={language === "ar" ? "rtl" : "ltr"} {...form.register(`description.${language}`)} />
        </Field>
      ))}
      <TextField id="product-slug" label={t("catalog.field.slug")} hint={t("catalog.field.slug.hint")} dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} className="max-w-sm" error={errors.slug} {...form.register("slug")} />
      <Controller
        control={form.control}
        name="featured"
        render={({ field }) => (
          <div className="flex min-h-11 items-center gap-2.5">
            <Checkbox id="product-featured" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
            <Label htmlFor="product-featured" className="text-[15px] font-normal">
              {t("catalog.field.featured.label")}
            </Label>
          </div>
        )}
      />
      <FormError error={errors.root} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {t("catalog.done")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
