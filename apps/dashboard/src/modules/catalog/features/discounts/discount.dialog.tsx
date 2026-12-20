import { DatePicker } from "@orvistra/ui/app/date-picker";
import { Field, fieldAria, FormError, type FormMessage, TextField } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { X } from "lucide-react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Discount, Discounts } from "../../shared/discounts.service";
import { LoadFailed } from "../../shared/load-failed";
import { formatWhen } from "../../shared/order-rules";
import { DISCOUNT_BOUNDS, type DiscountValues } from "./discount.schema";
import { useDiscountForm, useProductSearch } from "./use-discounts";

type Props = { workspaceId: string; data: Discounts; discount: Discount | undefined; open: boolean; onOpenChange: (open: boolean) => void };

/** A discount added or changed (commerce/discounts.md). UI only; see useDiscountForm. */
export function DiscountDialog({ workspaceId, data, discount, open, onOpenChange }: Props) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{discount ? t("discounts.form.editTitle") : t("discounts.form.addTitle")}</DialogTitle>
          <DialogDescription>{t("discounts.form.intro")}</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so it opens with the discount's own values each time. */}
        {open && <DiscountForm workspaceId={workspaceId} data={data} discount={discount} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function DiscountForm({ workspaceId, data, discount, onDone }: { workspaceId: string; data: Discounts; discount: Discount | undefined; onDone: () => void }) {
  const { t, locale } = useT();
  const { form, watched, submit, pending } = useDiscountForm(workspaceId, discount, data.minorUnits, locale, onDone);
  const { errors } = form.formState;
  const started = discount !== undefined && discount.state !== "scheduled";
  const choose = <K extends keyof DiscountValues>(name: K, id: string, label: string, options: Array<{ value: string; label: string; disabled?: boolean }>) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field id={id} label={label}>
          <Select value={field.value as string} onValueChange={field.onChange} disabled={pending}>
            <SelectTrigger {...fieldAria(id, {})}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    />
  );

  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      {choose("kind", "discount-kind", t("discounts.form.kind"), [
        { value: "code", label: t("discounts.kind.code") },
        { value: "automatic", label: t("discounts.kind.automatic") },
      ])}
      {watched.kind === "code" && <TextField id="discount-code" label={t("discounts.form.code")} hint={t("discounts.form.code.hint")} dir="ltr" autoComplete="off" maxLength={DISCOUNT_BOUNDS.codeMax} error={errors.code} {...form.register("code")} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id="discount-name-en" label={t("discounts.form.name.en")} hint={watched.kind === "code" ? t("discounts.form.name.optional") : undefined} error={errors.name?.en ?? errors.name?.root ?? (errors.name as { message?: string } | undefined)} {...form.register("name.en")} />
        <TextField id="discount-name-ar" label={t("discounts.form.name.ar")} dir="rtl" error={errors.name?.ar} {...form.register("name.ar")} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {choose("valueKind", "discount-value-kind", t("discounts.form.valueKind"), [
          { value: "percent", label: t("discounts.form.valueKind.percent") },
          { value: "fixed", label: data.currency ? t("discounts.form.valueKind.fixed", { currency: data.currency }) : t("discounts.form.valueKind.fixedNoCurrency"), disabled: !data.currency },
        ])}
        <TextField id="discount-value" label={t("discounts.form.value")} inputMode="decimal" dir="ltr" error={errors.value} {...form.register("value")} />
      </div>
      {choose("target", "discount-target", t("discounts.form.target"), [
        { value: "order", label: t("discounts.on.order") },
        { value: "products", label: t("discounts.form.target.products") },
      ])}
      {watched.target === "products" && <ProductsField workspaceId={workspaceId} chosen={form.getValues("products")} onChange={(products) => form.setValue("products", products, { shouldValidate: form.formState.isSubmitted })} error={errors.products?.root ?? errors.products} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id="discount-minimum" label={t("discounts.form.minimum")} hint={t("discounts.form.optional")} inputMode="decimal" dir="ltr" disabled={!data.currency} error={errors.minimum} {...form.register("minimum")} />
        <TextField id="discount-limit" label={t("discounts.form.usageLimit")} hint={t("discounts.form.usageLimit.hint")} inputMode="numeric" dir="ltr" error={errors.usageLimit} {...form.register("usageLimit")} />
      </div>
      {watched.kind === "code" && (
        <Controller
          control={form.control}
          name="oncePerShopper"
          render={({ field }) => (
            <div className="flex items-start gap-2">
              <Checkbox id="discount-once" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
              <Label htmlFor="discount-once" className="leading-snug">
                {t("discounts.form.oncePerShopper")}
              </Label>
            </div>
          )}
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {started ? (
          <div className="space-y-1.5 text-sm">
            <p className="font-medium">{t("discounts.form.startsOn")}</p>
            <p className="text-muted-foreground">{t("discounts.form.started", { when: formatWhen(discount.startsAt, locale) })}</p>
          </div>
        ) : (
          <Controller
            control={form.control}
            name="startsOn"
            render={({ field }) => (
              <Field id="discount-starts" label={t("discounts.form.startsOn")} hint={t("discounts.form.startsOn.hint")} error={errors.startsOn}>
                <DatePicker {...fieldAria("discount-starts", { error: errors.startsOn, hint: t("discounts.form.startsOn.hint") })} value={field.value} onChange={field.onChange} onBlur={field.onBlur} min={data.today} clearable placeholder={t("discounts.form.now")} />
              </Field>
            )}
          />
        )}
        <TextField id="discount-days" label={t("discounts.form.days")} hint={t("discounts.form.days.hint")} inputMode="numeric" dir="ltr" error={errors.days} {...form.register("days")} />
      </div>
      <FormError error={errors.root} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("discounts.form.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The products a discount is on: chosen from a search, each shown with a way to take it off. */
function ProductsField({ workspaceId, chosen, onChange, error }: { workspaceId: string; chosen: ReadonlyArray<{ id: string; title: string }>; onChange: (products: Array<{ id: string; title: string }>) => void; error?: FormMessage }) {
  const { t, locale } = useT();
  const search = useProductSearch(workspaceId);
  const has = new Set(chosen.map((product) => product.id));
  return (
    <fieldset className="space-y-2 rounded-md border border-dashed border-border p-3">
      <legend className="px-1 text-sm font-medium">{t("discounts.form.products")}</legend>
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {chosen.map((product) => (
            <li key={product.id} className="flex items-center gap-1 rounded-md border border-border ps-2 text-sm">
              {product.title}
              <Button type="button" variant="ghost" size="icon" aria-label={t("discounts.form.products.remove", { title: product.title })} onClick={() => onChange(chosen.filter((each) => each.id !== product.id))}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Label htmlFor="discount-find">{t("discounts.form.products.find")}</Label>
      <Input id="discount-find" value={search.typed} onChange={(event) => search.setTyped(event.target.value)} autoComplete="off" />
      {search.products.isError ? (
        <LoadFailed error={search.products.error} what={t("discounts.form.products.loadFailed")} retry={() => void search.products.refetch()} />
      ) : search.products.isPending ? (
        <Loader label={t("discounts.form.products.loading")} className="min-h-20" />
      ) : search.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("discounts.form.products.none")}</p>
      ) : (
        <ul className="relative max-h-48 space-y-1 overflow-auto">
          {search.items.slice(0, 8).map((item) => {
            const title = localText(item.title, locale);
            return (
              <li key={item.id}>
                <Button type="button" variant="ghost" size="sm" className="w-full justify-start" disabled={has.has(item.id) || chosen.length >= DISCOUNT_BOUNDS.products} onClick={() => onChange([...chosen, { id: item.id, title }])}>
                  {t("discounts.form.products.add", { title })}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <FormError error={error} />
    </fieldset>
  );
}
