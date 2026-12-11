import { errorKeyOf } from "@orvia/api-client/form";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvia/ui/ui/dialog";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { PendingSignup } from "../../shared/users.service";
import { useVerifySignup } from "./use-verify-signup";

/** Asks staff to confirm they checked the person owns the address, then verifies. UI only; see useVerifySignup. */
export function VerifySignupDialog({ signup }: { signup: PendingSignup }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { verify, pending, done, error, reset } = useVerifySignup(signup);

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t("users.verify.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("users.verify.title", { email: signup.email })}</DialogTitle>
          <DialogDescription>{t("users.verify.details", { name: signup.name, business: signup.businessName })}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">{t("users.verify.done", { email: signup.email })}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("common.done")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert>
              <AlertDescription>{t("users.verify.warning")}</AlertDescription>
            </Alert>
            {error != null && (
              <Alert variant="destructive">
                <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button loading={pending} onClick={verify}>
                {t("users.verify.submit")}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
