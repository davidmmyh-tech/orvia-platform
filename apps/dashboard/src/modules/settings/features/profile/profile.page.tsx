import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import type { ReactNode } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/session";
import { useProfile } from "./use-profile";

/**
 * Name, mobile and language, then sign-in details. The email and password changes and "sign out
 * everywhere" are their own features, passed in by the route. UI only; see useProfile.
 */
export function ProfilePage({
  me,
  changeEmail,
  changePassword,
  accounts,
  deleteUser,
  signOutEverywhere,
}: {
  me: Me;
  changeEmail: ReactNode;
  changePassword: ReactNode;
  /** The accounts card, with Leave. */
  accounts?: ReactNode;
  /** Delete my user. */
  deleteUser?: ReactNode;
  signOutEverywhere: ReactNode;
}) {
  const { t } = useT();
  const { form, submit, pending, saved } = useProfile(me);
  const { errors } = form.formState;

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-display text-2xl font-semibold">{t("settings.profile.title")}</h1>

      <Card>
        <CardContent className="pt-6">
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <TextField
              id="profile-name"
              label={t("settings.profile.name")}
              error={errors.name}
              autoComplete="name"
              {...form.register("name")}
            />
            <TextField
              id="profile-phone"
              label={t("auth.field.phone")}
              hint={t("auth.field.phoneHint")}
              error={errors.phone}
              type="tel"
              autoComplete="tel"
              dir="ltr"
              {...form.register("phone")}
            />
            <Controller
              control={form.control}
              name="locale"
              render={({ field }) => (
                <Field
                  id="profile-locale"
                  label={t("settings.profile.language")}
                  hint={t("settings.profile.languageHint")}
                  error={errors.locale}
                >
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      {...fieldAria("profile-locale", {
                        hint: t("settings.profile.languageHint"),
                        error: errors.locale,
                      })}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">{t("common.english")}</SelectItem>
                      <SelectItem value="ar">{t("common.arabic")}</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
            <div className="flex items-center gap-3">
              <Button type="submit" loading={pending}>
                {pending ? t("settings.profile.saving") : t("settings.profile.save")}
              </Button>
              {saved && (
                <span role="status" className="text-sm text-muted-foreground">
                  {t("settings.profile.saved")}
                </span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2 className="text-lg font-semibold">{t("settings.profile.security")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-sm text-muted-foreground">{t("settings.profile.email")}</p>
              <p className="font-medium">
                <bdi dir="ltr">{me.user.email}</bdi>
              </p>
            </div>
            {changeEmail}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="text-sm text-muted-foreground">{t("settings.profile.password")}</p>
            {changePassword}
          </div>
        </CardContent>
      </Card>

      {accounts}
      {signOutEverywhere}
      {deleteUser}
    </div>
  );
}
