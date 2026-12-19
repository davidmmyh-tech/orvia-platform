import { CountryPicker } from "@orvistra/ui/app/country-picker";
import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { FlagGate } from "@/lib/flag-gate";
import { useT } from "@/lib/i18n";
import { useStartAccount } from "./use-start-account";

/**
 * For a user who owns no account (they joined someone else's, left or were removed): starts their
 * own, with its first workspace. `startOpen`: the page was opened to do this. UI only; see useStartAccount.
 */
export function StartAccountCard({
  startOpen = false,
  onStarted,
}: {
  startOpen?: boolean;
  onStarted: (workspaceId: string) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(startOpen);
  const { form, submit, pending, reset } = useStartAccount(onStarted);
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return; // stays open until the API answers
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>
            <h2 className="text-lg font-semibold">{t("settings.start.title")}</h2>
          </CardTitle>
          <CardDescription>{t("settings.start.description")}</CardDescription>
        </div>
        <Dialog open={open} onOpenChange={onOpenChange}>
          <FlagGate flag="customer_signup" label={t("settings.start.open")}>
            <DialogTrigger asChild>
              <Button>{t("settings.start.open")}</Button>
            </DialogTrigger>
          </FlagGate>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings.start.title")}</DialogTitle>
              <DialogDescription>{t("settings.start.dialogDescription")}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={submit} noValidate>
              <FormError error={errors.root} />
              <TextField
                id="start-business-name"
                label={t("settings.start.businessName")}
                hint={t("settings.start.businessNameHint")}
                error={errors.businessName}
                autoComplete="organization"
                {...form.register("businessName")}
              />
              <Controller
                control={form.control}
                name="country"
                render={({ field }) => (
                  <Field
                    id="start-country"
                    label={t("settings.start.country")}
                    hint={t("settings.start.countryHint")}
                    error={errors.country}
                  >
                    <CountryPicker
                      {...fieldAria("start-country", {
                        hint: t("settings.start.countryHint"),
                        error: errors.country,
                      })}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder={t("settings.start.countryPlaceholder")}
                    />
                  </Field>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" loading={pending}>
                  {t("settings.start.submit")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
    </Card>
  );
}
