import { TextField } from "@orvistra/ui/app/form-field";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { BuyerField, Product, StoreLanguage } from "../../shared/catalog.service";
import { ChangeError, GroupError, Part } from "../../shared/parts";
import { type BuyerFieldValues, MAX_BUYER_FIELDS } from "./product.schema";
import { useBuyerFieldForm, useBuyerFields } from "./use-product";

/**
 * What a product asks the shopper when it is added to the cart (an engraving, a note): a row per
 * question, one opened at a time; saving one sends the whole list. UI only; see useBuyerFields.
 */
export function BuyerFieldsCard({ workspaceId, product, languages, locked }: { workspaceId: string; product: Product; languages: readonly StoreLanguage[]; locked: boolean }) {
  const { t, locale } = useT();
  const { open, setOpen, save } = useBuyerFields(workspaceId, product);
  const fields = product.buyerFields;
  const busy = save.isPending;
  return (
    <Part
      id="product-buyer-fields"
      title={t("catalog.buyer.title")}
      intro={t("catalog.buyer.intro", { max: MAX_BUYER_FIELDS })}
      action={
        !locked && (
          <Button variant="outline" size="sm" disabled={fields.length >= MAX_BUYER_FIELDS || busy} onClick={() => setOpen(fields.length)}>
            {t("catalog.buyer.add")}
          </Button>
        )
      }
    >
      {fields.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.buyer.empty")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {fields.map((field, at) => {
            const label = localText(field.label, locale);
            return (
              <li key={field.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-medium">{label}</span>
                  <Badge variant={field.required ? "info" : "off"}>{t(field.required ? "catalog.buyer.required" : "catalog.buyer.optional")}</Badge>
                </div>
                {!locked && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={busy} aria-label={t("catalog.editNamed", { name: label })} onClick={() => setOpen(at)}>
                      {t("catalog.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" disabled={busy} aria-label={t("catalog.removeNamed", { name: label })} onClick={() => save.mutate({ at, edited: null })}>
                      {t("catalog.remove")}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ChangeError error={open === null ? save.error : null} />
      <Dialog open={open !== null} onOpenChange={(next) => !next && !busy && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(open !== null && open < fields.length ? "catalog.buyer.edit" : "catalog.buyer.new")}</DialogTitle>
            <DialogDescription>{t("catalog.buyer.dialog")}</DialogDescription>
          </DialogHeader>
          {open !== null && <BuyerFieldForm key={open} field={fields[open]} languages={languages} pending={busy} error={save.error} onCancel={() => setOpen(null)} onDone={(edited) => save.mutate({ at: open, edited })} />}
        </DialogContent>
      </Dialog>
    </Part>
  );
}

function BuyerFieldForm({ field, languages, pending, error, onCancel, onDone }: { field: BuyerField | undefined; languages: readonly StoreLanguage[]; pending: boolean; error: unknown; onCancel: () => void; onDone: (edited: BuyerFieldValues) => void }) {
  const { t } = useT();
  const form = useBuyerFieldForm(field);
  const { errors } = form.formState;
  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onDone)} noValidate>
      {languages.map((language) => (
        <TextField key={language} id={`buyer-label-${language}`} label={t(`catalog.buyer.label.${language}`)} dir={language === "ar" ? "rtl" : "ltr"} autoComplete="off" error={errors.label?.[language]} {...form.register(`label.${language}`)} />
      ))}
      <GroupError error={errors.label?.root} />
      <TextField id="buyer-max" label={t("catalog.buyer.maxLength")} hint={t("catalog.buyer.maxLength.hint")} inputMode="numeric" dir="ltr" className="w-32" error={errors.maxLength} {...form.register("maxLength")} />
      <Controller
        control={form.control}
        name="required"
        render={({ field: required }) => (
          <div className="flex min-h-11 items-center gap-2.5">
            <Checkbox id="buyer-required" checked={required.value} onCheckedChange={(checked) => required.onChange(checked === true)} />
            <Label htmlFor="buyer-required" className="text-[15px] font-normal">
              {t("catalog.buyer.required.label")}
            </Label>
          </div>
        )}
      />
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
