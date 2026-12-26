import { errorKeyOf } from "@orvistra/api-client/form";
import { COUNTRY } from "@orvistra/content";
import { addressLine, placesOfAddress, readableNumber } from "@orvistra/templates";
import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Loader } from "@orvistra/ui/app/loader";
import { WeekHours } from "@orvistra/ui/app/week-hours";
import { dayProblem, spansText, WEEK, weekdayName } from "@orvistra/ui/lib/week-hours";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Label } from "@orvistra/ui/ui/label";
import { Switch } from "@orvistra/ui/ui/switch";
import type { ReactNode } from "react";
import { Controller, type FieldError, useWatch } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { AddressFields } from "@/modules/catalog";
import type { BusinessDetails } from "../../shared/brief.service";
import type { OpenPart } from "./use-brief";
import { hasAddress } from "./business-details.schema";
import { useBusinessDetails, useBusinessDetailsForm } from "./use-business-details";

/**
 * How people reach the business (business-details.md): a locked summary until Edit, like the
 * brief's sections, and one part of the page open at a time. Everyone in the workspace reads it;
 * the owner and admins change it. Its read is its own, so the brief shows whatever this does.
 * UI only; see use-business-details.
 */
export function BusinessDetailsSection({ workspaceId, open, setOpen }: { workspaceId: string; open: OpenPart; setOpen: (part: OpenPart) => void }) {
  const { t } = useT();
  const details = useBusinessDetails(workspaceId);
  const editing = open === "details";
  return (
    <section aria-labelledby="business-details-title">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>
              <h2 id="business-details-title" className="text-lg font-semibold">
                {t("brief.details.title")}
              </h2>
            </CardTitle>
            <p className="max-w-prose text-[13px] text-muted-foreground">{t("brief.details.intro")}</p>
          </div>
          {details.data?.canEdit && !editing && (
            <Button variant="outline" disabled={open !== null} aria-label={t("brief.edit.label", { section: t("brief.details.title") })} onClick={() => setOpen("details")}>
              {t("brief.edit")}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {details.isPending ? (
            <div className="flex min-h-40 items-center justify-center">
              <Loader />
            </div>
          ) : details.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {t("brief.details.loadFailed")} {t(errorKeyOf(details.error))}
                </span>
                <Button variant="outline" size="sm" onClick={() => void details.refetch()}>
                  {t("brief.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : editing && details.data.canEdit ? (
            <DetailsForm workspaceId={workspaceId} saved={details.data} onClose={() => setOpen(null)} />
          ) : (
            <DetailsSummary saved={details.data} />
          )}
        </CardContent>
      </Card>
    </section>
  );
}

/** What is saved, read only: each value, or that there is none; the address says who sees it. */
function DetailsSummary({ saved }: { saved: BusinessDetails }) {
  const { t, locale } = useT();
  const language = locale === "ar" ? "ar" : "en";
  const none = <span className="text-muted-foreground">{t("brief.details.none")}</span>;
  const latin = (value: string | null | undefined) => (value ? <bdi dir="ltr">{value}</bdi> : none);
  const { address } = saved;
  // Written as the store's pages write it. A place that left the list is not known any more: the street alone, until it is picked again.
  const places = address ? placesOfAddress(COUNTRY, { ...address, areaText: address.areaText ?? null }) : null;
  const open = WEEK.filter((day) => (saved.hours?.days[day] ?? []).length > 0);
  const empty = !saved.phone && !saved.whatsapp && !saved.email && !address && open.length === 0;
  if (empty) return <p className="text-muted-foreground">{t(saved.canEdit ? "brief.details.empty" : "brief.details.empty.member")}</p>;
  const rows: [label: string, value: ReactNode][] = [
    [t("brief.details.phone"), latin(saved.phone && readableNumber(saved.phone))],
    [t("brief.details.whatsapp"), latin(saved.whatsapp && readableNumber(saved.whatsapp))],
    [t("brief.details.email"), latin(saved.email)],
    [
      t("brief.details.address"),
      address ? (
        <span className="space-y-1.5">
          <bdi className="block">{places ? addressLine({ ...places, street: address.street, landmark: address.landmark ?? null, mapsLink: null }, language) : address.street}</bdi>
          {address.mapsLink && (
            <a href={address.mapsLink} target="_blank" rel="noopener noreferrer" className="block text-[13px] font-medium underline underline-offset-4">
              {t("brief.details.mapsLink.open")}
            </a>
          )}
          <Badge variant={saved.showAddress ? "ok" : "off"}>{t(saved.showAddress ? "brief.details.address.shown" : "brief.details.address.private")}</Badge>
        </span>
      ) : (
        none
      ),
    ],
    [
      t("brief.details.hours"),
      open.length > 0 ? (
        <ul className="space-y-0.5">
          {WEEK.map((day) => (
            <li key={day} className="flex flex-wrap gap-x-3">
              <span className="min-w-24">{weekdayName(day, locale)}</span>
              <span className="text-muted-foreground tabular-nums">{spansText(saved.hours?.days[day] ?? []) ?? t("brief.details.hours.closed")}</span>
            </li>
          ))}
        </ul>
      ) : (
        none
      ),
    ],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-[13px] text-muted-foreground">{label}</dt>
          <dd className="break-words text-[15px]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailsForm({ workspaceId, saved, onClose }: { workspaceId: string; saved: BusinessDetails; onClose: () => void }) {
  const { t } = useT();
  const details = useBusinessDetailsForm(workspaceId, saved, onClose);
  const { form, pending } = details;
  const { errors } = form.formState;
  const days = useWatch({ control: form.control, name: "hours.days" });
  const [address, landmark, mapsLink, showAddress] = useWatch({ control: form.control, name: ["address", "landmark", "mapsLink", "showAddress"] });
  const typed = hasAddress({ address, landmark, mapsLink });
  const removeAddress = () => {
    form.setValue("address", { governorate: "", area: "", areaText: "", city: "", line: "" });
    form.setValue("landmark", "");
    form.setValue("mapsLink", "");
    form.setValue("showAddress", false);
    form.clearErrors(["address", "landmark", "mapsLink", "showAddress"]);
  };

  return (
    <form className="space-y-6" onSubmit={details.submit} noValidate>
      <p className="max-w-prose rounded-lg border bg-muted/40 p-3 text-[13px]">{t("brief.details.public.note")}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="details-phone" label={t("brief.details.phone")} hint={t("brief.details.phone.hint")} inputMode="tel" dir="ltr" autoComplete="off" error={errors.phone} {...form.register("phone")} />
        <TextField id="details-whatsapp" label={t("brief.details.whatsapp")} hint={t("brief.details.whatsapp.hint")} inputMode="tel" dir="ltr" autoComplete="off" error={errors.whatsapp} {...form.register("whatsapp")} />
        <TextField id="details-email" label={t("brief.details.email")} hint={t("brief.details.email.hint")} inputMode="email" dir="ltr" autoComplete="off" error={errors.email} {...form.register("email")} />
      </div>

      <fieldset className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <legend className="font-medium">{t("brief.details.address")}</legend>
            <p className="max-w-prose text-[13px] text-muted-foreground">{t("brief.details.address.hint")}</p>
          </div>
          <Button type="button" variant="outline" size="sm" className={typed ? undefined : "invisible"} disabled={pending} onClick={removeAddress}>
            {t("brief.details.address.remove")}
          </Button>
        </div>
        <AddressFields country={details.country} control={form.control} register={form.register} errors={errors.address} idPrefix="details-address" />
        {/* Refused by the API about the address as a whole: said here, never nowhere. */}
        <FormError error={errors.address as FieldError | undefined} />
        <TextField id="details-landmark" label={t("brief.details.landmark")} hint={t("brief.details.landmark.hint")} dir="auto" error={errors.landmark} {...form.register("landmark")} />
        <TextField id="details-maps-link" label={t("brief.details.mapsLink")} hint={t("brief.details.mapsLink.hint")} inputMode="url" dir="ltr" autoComplete="off" error={errors.mapsLink} {...form.register("mapsLink")} />

        <div className="space-y-1.5 rounded-lg border p-4">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="details-show-address">{t("brief.details.showAddress")}</Label>
            <Controller control={form.control} name="showAddress" render={({ field }) => <Switch id="details-show-address" checked={field.value} onCheckedChange={field.onChange} disabled={pending} aria-describedby="details-show-address-note" />} />
          </div>
          <p id="details-show-address-note" className={errors.showAddress ? "text-[13px] font-semibold text-error" : "text-[13px] text-muted-foreground"} role={errors.showAddress ? "alert" : undefined}>
            {errors.showAddress ? t("brief.details.showAddress.needsAddress") : t(showAddress ? "brief.details.showAddress.on" : "brief.details.showAddress.off")}
          </p>
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="font-medium">{t("brief.details.hours")}</legend>
        <p className="text-[13px] text-muted-foreground">{t("brief.details.hours.hint")}</p>
        <WeekHours
          days={days}
          editing={details.editing}
          problem={details.editing && errors.hours?.days?.[details.editing] ? dayProblem(days[details.editing]) : null}
          canEdit
          disabled={pending}
          noneLabel={t("brief.details.hours.closed")}
          onEdit={details.edit}
          onChange={(day, spans) => form.setValue(`hours.days.${day}`, spans)}
          onDone={() => void details.doneEdit()}
          onCancel={details.cancelEdit}
        />
        <FormError error={errors.hours as FieldError | undefined} />
      </fieldset>

      <FormError error={errors.root} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending} disabled={details.editing !== null}>
          {t("brief.save")}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          {t("brief.cancel")}
        </Button>
      </div>
    </form>
  );
}
