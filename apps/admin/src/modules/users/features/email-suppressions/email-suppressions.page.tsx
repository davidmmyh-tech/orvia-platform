import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { useState } from "react";
import { useEmailSuppression } from "./use-email-suppression";

type Props = {
  email: string;
  onSearch: (email: string) => void;
};

const dateTimeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const REASONS = { bounced: "it bounced", complained: "its owner marked an email as spam" } as const;

/** Look up one exact address; lift its suppression once the person fixed their mailbox. Staff admins only. */
export function EmailSuppressionsPage({ email, onSearch }: Props) {
  const [typed, setTyped] = useState(email);
  const { suppression, lift, lifting, lifted, liftError } = useEmailSuppression(email);
  const found = suppression.data;

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Email suppressions</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          We stop emailing an address that bounced for good or marked us as spam. Addresses are stored as hashes, so search by the exact address.
        </p>
      </div>

      <form
        className="flex max-w-xl items-end gap-2"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          onSearch(typed.trim().toLowerCase());
        }}
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="suppression-email">Email</Label>
          <Input id="suppression-email" type="email" dir="ltr" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {suppression.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(suppression.error)}</AlertDescription>
        </Alert>
      )}

      {!email ? (
        <p className="text-sm text-muted-foreground">Enter an email to check it.</p>
      ) : found && !found.suppressed ? (
        <p role="status" className="text-sm">
          {lifted ? "Lifted. Emails go out to " : "Emails go out normally to "}
          <bdi dir="ltr">{found.email}</bdi>.
        </p>
      ) : found?.suppressed ? (
        <Alert>
          <AlertTitle>
            {"Emails to "}
            <bdi dir="ltr">{found.email}</bdi>
            {" are stopped"}
          </AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{`Since ${found.since ? dateTimeFormat.format(new Date(found.since)) : ""}, because ${found.reason ? REASONS[found.reason] : "of the provider"}. Lift it only when the person says their mailbox works again. Resend may keep its own list: lift it in Resend's dashboard too.`}</p>
            {liftError != null && <p className="text-destructive">{errorText(liftError)}</p>}
            <Button variant="outline" loading={lifting} onClick={lift}>
              Lift suppression
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
    </section>
  );
}
