import { placesOf } from "@orvistra/templates";
import { Field, fieldAria, TextField } from "@orvistra/ui/app/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { type Control, Controller, type FieldError, type FieldValues, type Path, type UseFormRegister, useWatch } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { AddressValues } from "./order-form.schema";

type Errors = Partial<Record<keyof AddressValues, FieldError>>;

/**
 * An address the way the store's country takes it (commerce/checkout.md, Addresses): in Egypt a
 * governorate and an area from the list, or "Other" typed; elsewhere a city. Then the street line.
 * For a form that holds it under `address`. UI only.
 */
export function AddressFields<Values extends FieldValues & { address: AddressValues }>({
  country,
  control,
  register,
  errors,
  idPrefix,
}: {
  country: string;
  control: Control<Values>;
  register: UseFormRegister<Values>;
  errors?: Errors;
  idPrefix: string;
}) {
  const { t, locale } = useT();
  const places = placesOf(country);
  const at = (key: keyof AddressValues) => `address.${key}` as Path<Values>;
  const governorate = useWatch({ control, name: at("governorate") }) as string;
  const area = useWatch({ control, name: at("area") }) as string;
  const areas = places?.find((place) => place.key === governorate)?.areas ?? [];
  const language = locale === "ar" ? "ar" : "en";

  return (
    <div className="space-y-4">
      {places ? (
        <>
          <Controller
            control={control}
            name={at("governorate")}
            render={({ field }) => (
              <Field id={`${idPrefix}-governorate`} label={t("orders.address.governorate")} error={errors?.governorate}>
                <Select value={field.value as string} onValueChange={field.onChange}>
                  <SelectTrigger {...fieldAria(`${idPrefix}-governorate`, { error: errors?.governorate })}>
                    <SelectValue placeholder={t("orders.address.choose")} />
                  </SelectTrigger>
                  <SelectContent>
                    {places.map((place) => (
                      <SelectItem key={place.key} value={place.key}>
                        {place.name[language]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          {governorate && (
            <Controller
              control={control}
              name={at("area")}
              render={({ field }) => (
                <Field id={`${idPrefix}-area`} label={t("orders.address.area")} error={errors?.area}>
                  <Select value={field.value as string} onValueChange={field.onChange}>
                    <SelectTrigger {...fieldAria(`${idPrefix}-area`, { error: errors?.area })}>
                      <SelectValue placeholder={t("orders.address.choose")} />
                    </SelectTrigger>
                    <SelectContent>
                      {areas.map((place) => (
                        <SelectItem key={place.key} value={place.key}>
                          {place.name[language]}
                        </SelectItem>
                      ))}
                      <SelectItem value="other">{t("orders.address.other")}</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
          )}
          {area === "other" && <TextField id={`${idPrefix}-area-text`} label={t("orders.address.areaText")} error={errors?.areaText} {...register(at("areaText"))} />}
        </>
      ) : (
        <TextField id={`${idPrefix}-city`} label={t("orders.address.city")} error={errors?.city} {...register(at("city"))} />
      )}
      <TextField id={`${idPrefix}-line`} dir="auto" label={t("orders.address.line")} error={errors?.line} {...register(at("line"))} />
    </div>
  );
}
