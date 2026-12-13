import { FormError, TextField } from "@orvia/ui/app/form-field";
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
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useChangePassword } from "./use-change-password";

/** UI only; see useChangePassword. */
export function ChangePasswordDialog() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, done, reset } = useChangePassword();
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return; // stays open until the save answers
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t("settings.password.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.password.title")}</DialogTitle>
          <DialogDescription>{t("settings.password.description")}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">{t("settings.password.done")}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("common.done")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <TextField
              id="current-password"
              label={t("settings.password.current")}
              error={errors.currentPassword}
              type="password"
              autoComplete="current-password"
              dir="ltr"
              {...form.register("currentPassword")}
            />
            <TextField
              id="new-password"
              label={t("settings.password.new")}
              hint={t("settings.password.newHint")}
              error={errors.password}
              type="password"
              autoComplete="new-password"
              dir="ltr"
              {...form.register("password")}
            />
            <TextField
              id="confirm-password"
              label={t("settings.password.confirm")}
              error={errors.confirm}
              type="password"
              autoComplete="new-password"
              dir="ltr"
              {...form.register("confirm")}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" loading={pending}>
                {t("settings.password.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
