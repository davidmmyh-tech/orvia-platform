import { Button } from "@orvia/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvia/ui/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvia/ui/ui/select";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { Field, fieldAria, FormError, TextField } from "@orvia/ui/app/form-field";
import { useT } from "@/lib/i18n";
import { GeneratedPassword } from "../../shared/generated-password";
import { STAFF_ROLE_LABELS, STAFF_ROLES } from "../../shared/staff-roles";
import { useCreateStaff } from "./use-create-staff";

/** Creates an account. The admin passes the username and password on to the person directly. UI only; see useCreateStaff. */
export function CreateStaffDialog() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, created, reset } = useCreateStaff();
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return; // stays open until the save answers
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>{t("staff.create.open")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("staff.create.title")}</DialogTitle>
          <DialogDescription>{t("staff.description")}</DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="space-y-4">
            <p>{t("staff.create.done", { username: created.account.username })}</p>
            {created.generatedPassword && (
              <GeneratedPassword password={created.generatedPassword} />
            )}
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("common.done")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={form.formState.errors.root} />
            <TextField
              id="create-displayName"
              label={t("staff.field.displayName")}
              error={errors.displayName}
              {...form.register("displayName")}
            />
            <TextField
              id="create-username"
              label={t("staff.field.username")}
              hint={t("staff.field.usernameHint")}
              error={errors.username}
              dir="ltr"
              autoCapitalize="none"
              spellCheck={false}
              {...form.register("username")}
            />
            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <Field id="create-role" label={t("staff.column.role")} error={errors.role}>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      {...fieldAria("create-role", { error: errors.role })}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STAFF_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {t(STAFF_ROLE_LABELS[role])}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
            <TextField
              id="create-password"
              label={t("staff.field.password")}
              hint={t("staff.field.passwordHint")}
              error={errors.password}
              type="password"
              autoComplete="new-password"
              dir="ltr"
              {...form.register("password")}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={pending}>
                {t("staff.create.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
