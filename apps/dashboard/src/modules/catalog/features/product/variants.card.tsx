import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { cn } from "@orvistra/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { Controller } from "react-hook-form";
import { fileUrl } from "@/lib/files/files.service";
import { useT } from "@/lib/i18n";
import { formatMoney, localText, variantName } from "../../shared/catalog-rules";
import type { Catalog, Product, ProductVariant } from "../../shared/catalog.service";
import { ChangeError, Part } from "../../shared/parts";
import { useVariantForm, useVariants } from "./use-product";

/**
 * What is sold: a row per variant with its price, cost, what is kept per unit, and how many are
 * left. A product with no options has one. Each is opened alone to change it; with options, a
 * combination that does not exist yet can be added and one can be removed. UI only.
 */
export function VariantsCard({ workspaceId, product, catalog, locked, settingsLink }: { workspaceId: string; product: Product; catalog: Catalog; locked: boolean; settingsLink?: (label: string) => ReactNode }) {
  const { t, locale } = useT();
  const { add, remove } = useVariants(workspaceId, product.id);
  const [editing, setEditing] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const { options, variants } = product;
  const simple = options.length === 0;
  const busy = add.isPending || remove.isPending;
  const money = (amount: number | null) => (amount === null || !catalog.currency ? t("catalog.none") : formatMoney(amount, catalog.currency, catalog.minorUnits, locale));
  const count = (amount: number | null) => (amount === null ? t("catalog.none") : new Intl.NumberFormat(locale).format(amount));
  const name = (variant: ProductVariant) => (simple ? t("catalog.variants.only") : variantName(variant, options, locale));
  const opened = variants.find((variant) => variant.id === editing);
  const picked = options.map((option) => chosen[option.id] ?? "");

  return (
    <Part id="product-variants" title={t("catalog.variants.title")} intro={t(simple ? "catalog.variants.intro.simple" : "catalog.variants.intro")}>
      {catalog.currency === null && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t(catalog.canManage ? "catalog.noCurrency" : "catalog.noCurrency.member")}</span>
            {catalog.canManage && settingsLink?.(t("catalog.noCurrency.link"))}
          </AlertDescription>
        </Alert>
      )}
      <Table aria-busy={busy}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("catalog.variants.variant")}</TableHead>
            <TableHead>{t("catalog.column.price")}</TableHead>
            <TableHead>{t("catalog.variants.cost")}</TableHead>
            <TableHead>{t("catalog.variants.keeps")}</TableHead>
            <TableHead>{t("catalog.column.stock")}</TableHead>
            <TableHead>{t("catalog.variants.sku")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("catalog.actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {variants.map((variant) => (
            <TableRow key={variant.id}>
              <TableRowHeader className="font-medium">{name(variant)}</TableRowHeader>
              <TableCell className="tabular-nums">
                {variant.salePrice === null ? (
                  money(variant.price)
                ) : (
                  <span className="flex flex-wrap items-baseline gap-2">
                    {money(variant.salePrice)}
                    <s className="text-sm text-muted-foreground">{money(variant.price)}</s>
                  </span>
                )}
              </TableCell>
              <TableCell className="tabular-nums">{money(variant.cost)}</TableCell>
              <TableCell className="tabular-nums">{money(variant.keeps)}</TableCell>
              <TableCell className="tabular-nums">
                <span className="flex flex-wrap items-center gap-2">
                  {count(variant.stock)}
                  {variant.low && <Badge variant="warn">{t("catalog.low")}</Badge>}
                </span>
              </TableCell>
              <TableCell>
                <bdi dir="ltr">{variant.sku ?? t("catalog.none")}</bdi>
              </TableCell>
              <TableCell>
                {!locked && (
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" disabled={busy} aria-label={t("catalog.editNamed", { name: name(variant) })} onClick={() => setEditing(variant.id)}>
                      {t("catalog.edit")}
                    </Button>
                    {!simple && (
                      <Button variant="ghost" size="sm" disabled={busy || variants.length === 1} aria-label={t("catalog.removeNamed", { name: name(variant) })} onClick={() => remove.mutate(variant.id)}>
                        {t("catalog.remove")}
                      </Button>
                    )}
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {!simple && !locked && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate(picked, { onSuccess: () => setChosen({}) });
          }}
        >
          {options.map((option) => (
            <div key={option.id} className="space-y-1.5">
              <Label htmlFor={`variant-add-${option.id}`}>{localText(option.name, locale)}</Label>
              <Select value={chosen[option.id] ?? ""} onValueChange={(value) => setChosen((before) => ({ ...before, [option.id]: value }))}>
                <SelectTrigger id={`variant-add-${option.id}`} className="w-40">
                  <SelectValue placeholder={t("catalog.variants.choose")} />
                </SelectTrigger>
                <SelectContent>
                  {option.values.map((value) => (
                    <SelectItem key={value.id} value={value.id}>
                      {localText(value.label, locale)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
          <Button type="submit" variant="outline" loading={add.isPending} disabled={picked.includes("") || remove.isPending}>
            {t("catalog.variants.add")}
          </Button>
        </form>
      )}
      <ChangeError error={add.error ?? remove.error} />

      <Dialog open={opened !== undefined} onOpenChange={(next) => !next && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{opened ? (simple ? t("catalog.variants.edit.simple") : t("catalog.variants.edit", { name: name(opened) })) : ""}</DialogTitle>
            <DialogDescription>{t("catalog.variants.dialog")}</DialogDescription>
          </DialogHeader>
          {opened && <VariantForm key={opened.id} workspaceId={workspaceId} productId={product.id} variant={opened} catalog={catalog} pictures={simple ? [] : product.pictures} onClose={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </Part>
  );
}

function VariantForm({ workspaceId, productId, variant, catalog, pictures, onClose }: { workspaceId: string; productId: string; variant: ProductVariant; catalog: Catalog; pictures: Product["pictures"]; onClose: () => void }) {
  const { t } = useT();
  const { form, submit, pending, error } = useVariantForm(workspaceId, productId, variant, catalog.minorUnits, onClose);
  const { errors } = form.formState;
  const priced = catalog.currency !== null;
  const amount = (label: string) => (catalog.currency ? t("catalog.variants.inCurrency", { label, currency: catalog.currency }) : label);
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="variant-price" label={amount(t("catalog.column.price"))} inputMode="decimal" dir="ltr" autoComplete="off" disabled={!priced} error={errors.price} {...form.register("price")} />
        <TextField id="variant-sale" label={amount(t("catalog.variants.salePrice"))} hint={t("catalog.variants.salePrice.hint")} inputMode="decimal" dir="ltr" autoComplete="off" disabled={!priced} error={errors.salePrice} {...form.register("salePrice")} />
        <TextField id="variant-cost" label={amount(t("catalog.variants.cost"))} hint={t("catalog.variants.cost.hint")} inputMode="decimal" dir="ltr" autoComplete="off" disabled={!priced} error={errors.cost} {...form.register("cost")} />
        <TextField id="variant-stock" label={t("catalog.variants.stock")} hint={t("catalog.variants.stock.hint")} inputMode="numeric" dir="ltr" autoComplete="off" error={errors.stock} {...form.register("stock")} />
        <TextField id="variant-sku" label={t("catalog.variants.sku")} hint={t("catalog.variants.sku.hint")} dir="ltr" autoComplete="off" error={errors.sku} {...form.register("sku")} />
      </div>
      {/* Its own picture is one of the product's: only where there is something to tell apart. */}
      {pictures.length > 0 && (
        <Controller
          control={form.control}
          name="pictureFileId"
          render={({ field }) => (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t("catalog.variants.picture")}</legend>
              <p className="text-[13px] text-muted-foreground">{t("catalog.variants.picture.hint")}</p>
              <div className="flex flex-wrap gap-2">
                {pictures.map((picture, at) => {
                  const chosen = field.value === picture.fileId;
                  return (
                    <button
                      key={picture.fileId}
                      type="button"
                      aria-pressed={chosen}
                      aria-label={t("catalog.pictures.nth", { n: at + 1 })}
                      onClick={() => field.onChange(chosen ? "" : picture.fileId)}
                      className={cn("size-16 overflow-hidden rounded-lg border-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", chosen ? "border-primary" : "border-transparent")}
                    >
                      <img src={fileUrl(workspaceId, { id: picture.fileId, hasThumbnail: true })} alt="" loading="lazy" className="size-full object-cover" />
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
        />
      )}
      <FormError error={errors.root} />
      {/* What the API refused and no field carries (the product is on the store, the SKU is taken). */}
      <ChangeError error={errors.root ? null : error} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("catalog.done")}
        </Button>
      </DialogFooter>
    </form>
  );
}
