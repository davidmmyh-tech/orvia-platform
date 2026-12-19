import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import { WorkspaceCheckboxes } from "../../shared/workspace-checkboxes";
import { useInvite } from "./use-invite";

/** UI only; see useInvite. */
export function InviteDialog({
  accountId,
  workspaces,
}: {
  accountId: string;
  workspaces: { id: string; name: string }[];
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, sentTo, reset } = useInvite(accountId);
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus aria-hidden />
          {t("account.invite.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("account.invite.title")}</DialogTitle>
          <DialogDescription>{t("account.invite.description")}</DialogDescription>
        </DialogHeader>
        {sentTo ? (
          <div className="space-y-4">
            <p role="status">{t("account.invite.sent", { email: sentTo })}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("common.done")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <TextField
              id="invite-email"
              label={t("account.invite.email")}
              error={errors.email}
              type="email"
              autoComplete="off"
              dir="ltr"
              {...form.register("email")}
            />
            <Controller
              control={form.control}
              name="workspaceIds"
              render={({ field }) => (
                <WorkspaceCheckboxes
                  id="invite-workspaces"
                  legend={t("account.invite.workspaces")}
                  workspaces={workspaces}
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.workspaceIds}
                />
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" loading={pending}>
                {t("account.invite.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
