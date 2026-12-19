import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { useState } from "react";
import type { PendingSignup } from "../../shared/users.service";
import { useVerifySignup } from "./use-verify-signup";

/** Asks staff to confirm they checked the person owns the address, then verifies. UI only; see useVerifySignup. */
export function VerifySignupDialog({ signup }: { signup: PendingSignup }) {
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
          Verify
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`Verify ${signup.email} by hand?`}</DialogTitle>
          <DialogDescription>{`This creates ${signup.name}'s account and the workspace ${signup.businessName}. They then sign in with the password they chose. Other sign-ups for this email are removed.`}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">{`Verified. ${signup.email} can sign in now.`}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert>
              <AlertDescription>{"Only verify after confirming another way that this person owns the address, for example they wrote to support from it. Verifying someone else's attempt hands them this email."}</AlertDescription>
            </Alert>
            {error != null && (
              <Alert variant="destructive">
                <AlertDescription>{errorText(error)}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button loading={pending} onClick={verify}>
                Verify sign-up
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
