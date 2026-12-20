import { placesOf } from "@orvistra/templates";
import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Label } from "@orvistra/ui/ui/label";
import { ArrowDown, ArrowUp } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { formatMoney, localText } from "../../shared/catalog-rules";
import type { CheckoutSettings, ShippingKind, ShippingWay, ShippingWayInput, StoreLanguage } from "../../shared/catalog.service";
import { LoadFailed } from "../../shared/load-failed";
import { ChangeError, Fact, GroupError, Part } from "../../shared/parts";
import { MAX_SHIPPING_WAYS } from "./shipping.schema";
import { useOrderChatForm, useShipping, useWayForm, useWays } from "./use-shipping";

/**
 * How the store's orders reach shoppers (commerce/checkout.md): its ways, then its number for
 * orders through chat. Anyone in the workspace sees them; the account's owner and admins change
 * them. The links come from the route. UI only; see useShipping.
 */
export function ShippingPage({ workspaceId, back, settingsLink, websiteLink }: { workspaceId: string; back: (label: string) => ReactNode; settingsLink?: (label: string) => ReactNode; websiteLink?: (label: string) => ReactNode }) {
  const { t } = useT();
  const { shipping, catalog } = useShipping(workspaceId);

  if (shipping.isPending || catalog.isPending) return <PageLoader label={t("catalog.shipping.loading")} />;
  if (shipping.isError || catalog.isError) {
    const failed = shipping.isError ? shipping : catalog;
    return <LoadFailed error={failed.error} what={t("catalog.shipping.loadFailed")} retry={() => void failed.refetch()} websiteLink={websiteLink} />;
  }
  const settings = shipping.data;

  return (
    <div className="max-w-3xl space-y-6">
      <div>{back(t("catalog.product.back"))}</div>
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("catalog.shipping.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("catalog.shipping.intro")}</p>
      </header>
      {settings.currency === null ? (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t(settings.canManage ? "catalog.shipping.noCurrency" : "catalog.noCurrency.member")}</span>
            {settings.canManage && settingsLink?.(t("catalog.noCurrency.link"))}
          </AlertDescription>
        </Alert>
      ) : (
        settings.ways.length === 0 && (
          <Alert variant="warning">
            <AlertDescription>{t("catalog.shipping.noWays")}</AlertDescription>
          </Alert>
        )
      )}
      <WaysCard workspaceId={workspaceId} settings={settings} languages={catalog.data.languages} />
      <OrderChatCard workspaceId={workspaceId} settings={settings} />
      {!settings.canManage && <p className="text-sm text-muted-foreground">{t("catalog.store.memberOnly")}</p>}
    </div>
  );
}

function WaysCard({ workspaceId, settings, languages }: { workspaceId: string; settings: CheckoutSettings; languages: readonly StoreLanguage[] }) {
  const { t } = useT();
  const { open, setOpen, save, remove, order, busy } = useWays(workspaceId, settings);
  const { ways, currency, canManage } = settings;
  const full = ways.length >= MAX_SHIPPING_WAYS;
  const editing = open && "at" in open ? ways[open.at] : undefined;
  const kind: ShippingKind = editing?.kind ?? (open && "kind" in open ? open.kind : "delivery");
  return (
    <Part
      id="shipping-ways"
      title={t("catalog.shipping.ways")}
      intro={t("catalog.shipping.ways.intro")}
      action={
        canManage &&
        currency !== null && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={full || busy} onClick={() => setOpen({ kind: "delivery" })}>
              {t("catalog.shipping.add.delivery")}
            </Button>
            <Button variant="outline" size="sm" disabled={full || busy} onClick={() => setOpen({ kind: "pickup" })}>
              {t("catalog.shipping.add.pickup")}
            </Button>
          </div>
        )
      }
    >
      {ways.length === 0 ? (
        <p className="text-muted-foreground">{t("catalog.shipping.empty")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {ways.map((way, at) => (
            <WayRow key={way.id} way={way} settings={settings} at={at} busy={busy} onMove={(by) => order.mutate({ at, by })} onEdit={() => setOpen({ at })} onRemove={() => remove.mutate(at)} />
          ))}
        </ul>
      )}
      <ChangeError error={open === null ? (remove.error ?? order.error ?? save.error) : null} />
      <Dialog open={open !== null} onOpenChange={(next) => !next && !busy && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(editing ? "catalog.shipping.edit" : kind === "pickup" ? "catalog.shipping.new.pickup" : "catalog.shipping.new.delivery")}</DialogTitle>
            <DialogDescription>{t(kind === "pickup" ? "catalog.shipping.dialog.pickup" : "catalog.shipping.dialog.delivery")}</DialogDescription>
          </DialogHeader>
          {open !== null && (
            <WayForm
              key={JSON.stringify(open)}
              way={editing}
              kind={kind}
              settings={settings}
              languages={languages}
              pending={save.isPending}
              error={save.error}
              onCancel={() => setOpen(null)}
              onDone={(way) => save.mutate(way)}
            />
          )}
        </DialogContent>
      </Dialog>
    </Part>
  );
}

/** A way's summary: its name and kind, what it costs and where it goes; then moving, editing and removing. */
function WayRow({ way, settings, at, busy, onMove, onEdit, onRemove }: { way: ShippingWay; settings: CheckoutSettings; at: number; busy: boolean; onMove: (by: -1 | 1) => void; onEdit: () => void; onRemove: () => void }) {
  const { t, locale } = useT();
  const name = localText(way.name, locale);
  const money = (amount: number) => (settings.currency ? formatMoney(amount, settings.currency, settings.minorUnits, locale) : String(amount));
  const places = placesOf(settings.country ?? "");
  const reach =
    way.kind === "pickup"
      ? localText(way.pickupAddress ?? { en: "", ar: "" }, locale)
      : way.zones.length === 0
        ? t("catalog.shipping.everywhere")
        : new Intl.ListFormat(locale, { type: "unit" }).format(way.zones.map((key) => places?.find((place) => place.key === key)?.name[locale] ?? key));
  const time = localText(way.deliveryTime, locale);
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{name}</span>
          <Badge variant={way.kind === "pickup" ? "info" : "off"}>{t(way.kind === "pickup" ? "catalog.shipping.kind.pickup" : "catalog.shipping.kind.delivery")}</Badge>
        </div>
        <p className="text-sm tabular-nums">
          {way.price === 0 ? t("catalog.shipping.free") : money(way.price)}
          {way.freeOver !== null && ` · ${t("catalog.shipping.freeOver.note", { amount: money(way.freeOver) })}`}
          {time && ` · ${time}`}
        </p>
        <p className="text-sm text-muted-foreground">{reach}</p>
      </div>
      {settings.canManage && (
        <div className="flex gap-1">
          <Button variant="ghost" size="icon-sm" disabled={busy || at === 0} aria-label={t("catalog.moveUp", { name })} onClick={() => onMove(-1)}>
            <ArrowUp aria-hidden />
          </Button>
          <Button variant="ghost" size="icon-sm" disabled={busy || at === settings.ways.length - 1} aria-label={t("catalog.moveDown", { name })} onClick={() => onMove(1)}>
            <ArrowDown aria-hidden />
          </Button>
          <Button variant="outline" size="sm" disabled={busy} aria-label={t("catalog.editNamed", { name })} onClick={onEdit}>
            {t("catalog.edit")}
          </Button>
          <Button variant="ghost" size="sm" disabled={busy} aria-label={t("catalog.removeNamed", { name })} onClick={onRemove}>
            {t("catalog.remove")}
          </Button>
        </div>
      )}
    </li>
  );
}

function WayForm({ way, kind, settings, languages, pending, error, onCancel, onDone }: { way: ShippingWay | undefined; kind: ShippingKind; settings: CheckoutSettings; languages: readonly StoreLanguage[]; pending: boolean; error: unknown; onCancel: () => void; onDone: (way: ShippingWayInput) => void }) {
  const { t, locale } = useT();
  const { form, submit } = useWayForm(way, kind, settings.minorUnits, onDone);
  const { errors } = form.formState;
  const places = placesOf(settings.country ?? "");
  const everywhere = form.watch("everywhere");
  const dir = (language: StoreLanguage) => (language === "ar" ? "rtl" : "ltr");
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {languages.map((language) => (
        <TextField key={language} id={`way-name-${language}`} label={t(`catalog.shipping.name.${language}`)} dir={dir(language)} autoComplete="off" error={errors.name?.[language]} {...form.register(`name.${language}`)} />
      ))}
      <GroupError error={errors.name?.root} />
      <div className="flex flex-wrap gap-4">
        <TextField id="way-price" label={t("catalog.shipping.price")} hint={t("catalog.shipping.price.hint", { currency: settings.currency ?? "" })} inputMode="decimal" dir="ltr" className="w-36" error={errors.price} {...form.register("price")} />
        <TextField id="way-free-over" label={t("catalog.shipping.freeOver")} hint={t("catalog.shipping.freeOver.hint")} inputMode="decimal" dir="ltr" className="w-36" error={errors.freeOver} {...form.register("freeOver")} />
      </div>
      {kind === "delivery" ? (
        <>
          {languages.map((language) => (
            <TextField key={language} id={`way-time-${language}`} label={t(`catalog.shipping.time.${language}`)} hint={t("catalog.shipping.time.hint")} dir={dir(language)} autoComplete="off" error={errors.deliveryTime?.[language]} {...form.register(`deliveryTime.${language}`)} />
          ))}
          {places && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t("catalog.shipping.zones")}</legend>
              <Controller
                control={form.control}
                name="everywhere"
                render={({ field }) => (
                  <div className="flex min-h-11 items-center gap-2.5">
                    <Checkbox id="way-everywhere" checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    <Label htmlFor="way-everywhere" className="text-[15px] font-normal">
                      {t("catalog.shipping.everywhere.label")}
                    </Label>
                  </div>
                )}
              />
              {!everywhere && (
                <Controller
                  control={form.control}
                  name="zones"
                  render={({ field }) => (
                    <div className="relative grid max-h-64 grid-cols-1 gap-x-4 overflow-auto rounded-md border border-border p-3 sm:grid-cols-2">
                      {places.map((place) => {
                        const id = `way-zone-${place.key}`;
                        const checked = field.value.includes(place.key);
                        return (
                          <div key={place.key} className="flex min-h-9 items-center gap-2.5">
                            <Checkbox id={id} checked={checked} onCheckedChange={(next) => field.onChange(next === true ? [...field.value, place.key] : field.value.filter((key) => key !== place.key))} />
                            <Label htmlFor={id} className="text-[15px] font-normal">
                              {place.name[locale]}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  )}
                />
              )}
              <GroupError error={errors.zones} />
            </fieldset>
          )}
        </>
      ) : (
        <>
          {languages.map((language) => (
            <TextField key={language} id={`way-pickup-${language}`} label={t(`catalog.shipping.pickupAddress.${language}`)} dir={dir(language)} autoComplete="off" error={errors.pickupAddress?.[language]} {...form.register(`pickupAddress.${language}`)} />
          ))}
          <GroupError error={errors.pickupAddress?.root} />
        </>
      )}
      <FormError error={errors.root} />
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

/** The number shoppers reach about an order: a locked summary, changed by the account's owner and admins. */
function OrderChatCard({ workspaceId, settings }: { workspaceId: string; settings: CheckoutSettings }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  return (
    <Part
      id="shipping-chat"
      title={t("catalog.shipping.chat")}
      intro={t("catalog.shipping.chat.intro")}
      action={
        settings.canManage &&
        !editing && (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            {t("catalog.edit")}
          </Button>
        )
      }
    >
      {editing ? (
        <OrderChatForm workspaceId={workspaceId} settings={settings} onClose={() => setEditing(false)} />
      ) : (
        <dl className="divide-y divide-border">
          <Fact label={t("catalog.shipping.chat.number")}>
            {settings.orderChatPhone ? (
              <span dir="ltr" className="tabular-nums">
                {settings.orderChatPhone}
              </span>
            ) : (
              t("catalog.shipping.chat.none")
            )}
          </Fact>
        </dl>
      )}
    </Part>
  );
}

function OrderChatForm({ workspaceId, settings, onClose }: { workspaceId: string; settings: CheckoutSettings; onClose: () => void }) {
  const { t } = useT();
  const { form, submit, pending, error } = useOrderChatForm(workspaceId, settings, onClose);
  const { errors } = form.formState;
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <TextField id="order-chat-phone" label={t("catalog.shipping.chat.number")} hint={t(settings.country === "EG" ? "catalog.shipping.chat.hint.eg" : "catalog.shipping.chat.hint")} inputMode="tel" dir="ltr" autoComplete="off" className="w-64" error={errors.phone} {...form.register("phone")} />
      <FormError error={errors.root} />
      <ChangeError error={errors.root || errors.phone ? null : error} />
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
