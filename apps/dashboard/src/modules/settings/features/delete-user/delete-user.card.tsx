import { errorKeyOf } from "@orvia/api-client/form";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { Loader } from "@orvia/ui/app/loader";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvia/ui/ui/card";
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
import type { UserDeletion } from "../../shared/settings.service";
import { useDeleteUser } from "./use-delete-user";

/** Everything "Delete my user" deletes, from the API's preview (deleting-accounts-and-users.md, Rules). */
function Summary({ preview }: { preview: UserDeletion }) {
  const { t, locale } = useT();
  const list = (names: string[]) =>
    new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(iso));
  return (
    <div className="space-y-3 text-sm">
      {preview.account == null ? (
        <p className="font-semibold">{t("settings.deleteUser.now")}</p>
      ) : (
        <>
          <p>
            {t("settings.deleteUser.account", {
              workspaces: list(preview.account.workspaces),
              date: date(preview.account.scheduledFor ?? preview.dueAt),
            })}
          </p>
          {preview.account.memberCount > 0 && (
            <p>{t("settings.deleteUser.members", { count: preview.account.memberCount })}</p>
          )}
          <p className="font-semibold">{t("settings.deleteUser.later")}</p>
        </>
      )}
      {preview.leaves.length > 0 && (
        <>
          <p>{t("settings.deleteUser.leaves")}</p>
          <ul className="list-disc ps-5">
            {preview.leaves.map((a) => (
              <li key={a.id}>{list(a.workspaces)}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** UI only; see useDeleteUser. */
export function DeleteUserCard({
  onDeleted,
  onScheduled,
}: {
  onDeleted: () => void;
  onScheduled: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { preview, form, submit, pending, reset } = useDeleteUser(open, { onDeleted, onScheduled });
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) reset();
    setOpen(next);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">{t("settings.deleteUser.title")}</h2>
        </CardTitle>
        <CardDescription>{t("settings.deleteUser.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogTrigger asChild>
            <Button variant="destructive">{t("settings.deleteUser.open")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("settings.deleteUser.dialogTitle")}</DialogTitle>
              <DialogDescription>{t("settings.deleteUser.dialogDescription")}</DialogDescription>
            </DialogHeader>
            {preview.isPending && <Loader label={t("settings.deleteUser.loading")} />}
            {preview.error != null && (
              <Alert variant="destructive">
                <AlertDescription>{t(errorKeyOf(preview.error))}</AlertDescription>
              </Alert>
            )}
            {preview.data && (
              <form className="space-y-4" onSubmit={submit} noValidate>
                <Summary preview={preview.data} />
                <FormError error={errors.root} />
                <TextField
                  id="delete-user-password"
                  label={t("settings.deleteUser.password")}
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
                  <Button type="submit" variant="destructive" loading={pending}>
                    {t("settings.deleteUser.submit")}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
