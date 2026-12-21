import { FormError, Field, fieldAria, TextField } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { X } from "lucide-react";
import { type Control, Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { AddressFields } from "../../shared/address-fields";
import { localText, variantName } from "../../shared/catalog-rules";
import type { CheckoutSettings } from "../../shared/catalog.service";
import { LoadFailed } from "../../shared/load-failed";
import { ORDER_QUANTITY_MAX, POST_CHANNELS, type TypeOrderValues } from "../../shared/order-form.schema";
import { useOrderCampaigns, useProductPicker, useTypeOrderData, useTypeOrderForm } from "./use-type-order";

/** A select's value cannot be empty: this one stands for "not said". */
const NOT_SAID = "none";

/** An order typed in for a shopper who called or wrote (commerce/orders.md). UI only; see useTypeOrderForm. */
export function TypeOrderDialog({ workspaceId, open, onOpenChange, onTyped }: { workspaceId: string; open: boolean; onOpenChange: (open: boolean) => void; onTyped: (orderId: string) => void }) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("orders.type.title")}</DialogTitle>
          <DialogDescription>{t("orders.type.intro")}</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so it opens empty each time. */}
        {open && <TypeOrderBody workspaceId={workspaceId} onCancel={() => onOpenChange(false)} onTyped={onTyped} />}
      </DialogContent>
    </Dialog>
  );
}

function TypeOrderBody({ workspaceId, onCancel, onTyped }: { workspaceId: string; onCancel: () => void; onTyped: (orderId: string) => void }) {
  const { t, locale } = useT();
  const { shipping, catalog } = useTypeOrderData(workspaceId);
  if (shipping.isPending || catalog.isPending) return <Loader label={t("orders.loading")} className="min-h-64" />;
  if (shipping.isError) return <LoadFailed error={shipping.error} what={t("orders.loadFailed")} retry={() => void shipping.refetch()} />;
  if (catalog.isError) return <LoadFailed error={catalog.error} what={t("orders.loadFailed")} retry={() => void catalog.refetch()} />;
  if (shipping.data.ways.length === 0)
    return (
      <Alert>
        <AlertDescription>{t("orders.type.noWays")}</AlertDescription>
      </Alert>
    );
  return <TypeOrderForm workspaceId={workspaceId} settings={shipping.data} language={locale === "ar" && catalog.data.languages.includes("ar") ? "ar" : (catalog.data.languages[0] ?? "en")} languages={catalog.data.languages} onCancel={onCancel} onTyped={onTyped} />;
}

function TypeOrderForm({ workspaceId, settings, language, languages, onCancel, onTyped }: { workspaceId: string; settings: CheckoutSettings; language: "en" | "ar"; languages: ReadonlyArray<"en" | "ar">; onCancel: () => void; onTyped: (orderId: string) => void }) {
  const { t, locale } = useT();
  const country = settings.country ?? "";
  const { form, lines, submit, pending, add, setQuantity, remove } = useTypeOrderForm(workspaceId, country, language, onTyped);
  const { errors } = form.formState;
  const delivery = form.watch("delivery");
  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <TextField id="type-name" label={t("orders.type.name")} autoComplete="off" error={errors.name} {...form.register("name")} />
      <TextField id="type-phone" label={t("orders.type.phone")} dir="ltr" inputMode="tel" autoComplete="off" error={errors.phone} {...form.register("phone")} />
      <TextField id="type-email" label={t("orders.type.email")} hint={t("orders.type.email.hint")} dir="ltr" type="email" autoComplete="off" error={errors.email} {...form.register("email")} />
      {languages.length > 1 && (
        <Controller
          control={form.control}
          name="language"
          render={({ field }) => (
            <Field id="type-language" label={t("orders.type.language")}>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger {...fieldAria("type-language", {})}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {languages.map((each) => (
                    <SelectItem key={each} value={each}>
                      {t(`orders.language.${each}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
      )}
      <Controller
        control={form.control}
        name="way"
        render={({ field }) => (
          <Field id="type-way" label={t("orders.type.way")} error={errors.way}>
            <Select
              value={field.value}
              onValueChange={(id) => {
                field.onChange(id);
                form.setValue("delivery", settings.ways.find((way) => way.id === id)?.kind === "delivery");
              }}
            >
              <SelectTrigger {...fieldAria("type-way", { error: errors.way })}>
                <SelectValue placeholder={t("orders.address.choose")} />
              </SelectTrigger>
              <SelectContent>
                {settings.ways.map((way) => (
                  <SelectItem key={way.id} value={way.id}>
                    {localText(way.name, locale)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      />
      {delivery && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">{t("orders.edit.address")}</legend>
          <AddressFields<TypeOrderValues> country={country} control={form.control} register={form.register} errors={errors.address} idPrefix="type-address" />
        </fieldset>
      )}

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">{t("orders.type.items")}</legend>
        {lines.length > 0 && (
          <ul className="divide-y divide-border rounded-md border border-border">
            {lines.map((line, at) => (
              <li key={line.variantId} className="flex items-center gap-3 p-3">
                <span className="min-w-0 flex-1">{line.label}</span>
                <Input
                  aria-label={t("orders.edit.quantity", { item: line.label })}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={ORDER_QUANTITY_MAX}
                  className="w-20 tabular-nums"
                  value={line.quantity}
                  onChange={(event) => setQuantity(at, Math.max(1, Math.min(ORDER_QUANTITY_MAX, Number(event.target.value) || 1)))}
                />
                <Button type="button" variant="ghost" size="icon" aria-label={t("orders.edit.remove", { item: line.label })} onClick={() => remove(at)}>
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <ProductPicker workspaceId={workspaceId} onPick={(line) => add(line)} />
        <FormError error={errors.lines?.root ?? errors.lines} />
      </fieldset>

      <CameFrom workspaceId={workspaceId} control={form.control} />

      <FormError error={errors.campaignId ?? errors.root} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("orders.type.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Where the shopper came from, as the merchant knows it: optional, and shown in the revenue report as typed. */
function CameFrom({ workspaceId, control }: { workspaceId: string; control: Control<TypeOrderValues> }) {
  const { t } = useT();
  const campaigns = useOrderCampaigns(workspaceId);
  const pick = (name: "cameFrom" | "campaignId", id: string, label: string, none: string, options: Array<{ value: string; label: string }>, hint?: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field id={id} label={label} hint={hint}>
          <Select value={field.value || NOT_SAID} onValueChange={(value) => field.onChange(value === NOT_SAID ? "" : value)}>
            <SelectTrigger {...fieldAria(id, { hint })}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NOT_SAID}>{none}</SelectItem>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  <bdi>{option.label}</bdi>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    />
  );
  return (
    <>
      {pick("cameFrom", "type-from", t("orders.type.from"), t("orders.type.from.unknown"), POST_CHANNELS.map((channel) => ({ value: channel, label: t(`brief.channel.${channel}`) })), t("orders.type.from.hint"))}
      {campaigns.items.length > 0 && pick("campaignId", "type-campaign", t("orders.type.campaign"), t("orders.type.campaign.none"), campaigns.items.map((campaign) => ({ value: campaign.id, label: campaign.title })))}
      {campaigns.failed && (
        <p className="text-sm text-muted-foreground">
          {t("orders.type.campaign.loadFailed")}{" "}
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={campaigns.retry}>
            {t("common.retry")}
          </Button>
        </p>
      )}
    </>
  );
}

/** Find a published product, then add it: at once when it has one variant, after choosing one otherwise. */
function ProductPicker({ workspaceId, onPick }: { workspaceId: string; onPick: (line: TypeOrderValues["lines"][number]) => void }) {
  const { t, locale } = useT();
  const picker = useProductPicker(workspaceId);
  const product = picker.product.data;
  return (
    <div className="space-y-2 rounded-md border border-dashed border-border p-3">
      <Label htmlFor="type-find">{t("orders.type.find")}</Label>
      <Input id="type-find" value={picker.typed} onChange={(event) => picker.setTyped(event.target.value)} autoComplete="off" />
      {picker.products.isError ? (
        <LoadFailed error={picker.products.error} what={t("orders.loadFailed")} retry={() => void picker.products.refetch()} />
      ) : picker.products.isPending ? (
        <Loader label={t("orders.loading")} className="min-h-20" />
      ) : picker.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("orders.type.noProducts")}</p>
      ) : (
        <ul className="relative max-h-48 space-y-1 overflow-auto">
          {picker.items.slice(0, 8).map((item) => {
            const title = localText(item.title, locale);
            return (
              <li key={item.id}>
                <Button type="button" variant={picker.productId === item.id ? "secondary" : "ghost"} size="sm" className="w-full justify-start" onClick={() => picker.setProductId(item.id)}>
                  {title}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {picker.productId && picker.product.isPending && <Loader label={t("orders.loading")} className="min-h-12" />}
      {product && (
        <div className="flex flex-wrap gap-2">
          {product.variants
            .filter((variant) => variant.price !== null)
            .map((variant) => {
              const name = variantName(variant, product.options, locale);
              const label = [localText(product.title, locale), name].filter(Boolean).join(" · ");
              return (
                <Button key={variant.id} type="button" variant="outline" size="sm" onClick={() => onPick({ variantId: variant.id, label, quantity: 1 })}>
                  {t("orders.type.add", { item: label })}
                </Button>
              );
            })}
        </div>
      )}
    </div>
  );
}
