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
import { useChangeEmail } from "./use-change-email";

/** UI only; see useChangeEmail. */
export function ChangeEmailDialog() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, sentTo, reset } = useChangeEmail();
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t("settings.email.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.email.title")}</DialogTitle>
          <DialogDescription>{t("settings.email.description")}</DialogDescription>
        </DialogHeader>
        {sentTo ? (
          <div className="space-y-4">
            <p role="status">{t("settings.email.done", { email: sentTo })}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("common.done")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <TextField
              id="new-email"
              label={t("settings.email.new")}
              error={errors.newEmail}
              type="email"
              autoComplete="email"
              dir="ltr"
              {...form.register("newEmail")}
            />
            <TextField
              id="email-password"
              label={t("settings.email.password")}
              error={errors.password}
              type="password"
              autoComplete="current-password"
              dir="ltr"
              {...form.register("password")}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" loading={pending}>
                {t("settings.email.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
