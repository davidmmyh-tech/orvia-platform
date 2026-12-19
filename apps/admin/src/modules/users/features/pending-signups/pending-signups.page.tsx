import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { pendingSignupsQuery } from "../../shared/pending-signups-query";
import type { PendingSignup } from "../../shared/users.service";

type Props = {
  /** The email searched, kept in the address so a refresh keeps it. */
  email: string;
  onSearch: (email: string) => void;
  /** The action for one sign-up (the verify dialog). */
  action: (signup: PendingSignup) => ReactNode;
};

/** Search by exact email, then one row per waiting sign-up. Staff admins only (the route and the API check). */
export function PendingSignupsPage({ email, onSearch, action }: Props) {
  const locale = "en";
  const [typed, setTyped] = useState(email);
  const signups = useQuery(pendingSignupsQuery(email));
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const countryNames = new Intl.DisplayNames([locale], { type: "region" });

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Pending sign-ups</h1>
        <p className="max-w-prose text-sm text-muted-foreground">Sign-ups still waiting for their email link. Search by the exact email to verify one by hand, for a customer whose email never arrived.</p>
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
          <Label htmlFor="pending-email">Email</Label>
          <Input id="pending-email" type="email" dir="ltr" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {signups.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(signups.error)}</AlertDescription>
        </Alert>
      )}

      {!email ? (
        <p className="text-sm text-muted-foreground">Enter an email to see its sign-ups.</p>
      ) : signups.data?.length === 0 ? (
        <p className="text-sm text-muted-foreground">{`No sign-ups are waiting for ${email}. It may be verified already, or the link expired.`}</p>
      ) : (
        <Table aria-busy={signups.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Business</TableHead>
              <TableHead>Signed up</TableHead>
              <TableHead>Link expires</TableHead>
              <TableHead>
                <span className="sr-only">Action</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {signups.isPending && <TableLoadingRows columns={5} />}
            {signups.data?.map((signup) => (
              <TableRow key={signup.id}>
                <TableRowHeader>
                  <span className="block font-semibold">{signup.name}</span>
                  <bdi dir="ltr" className="block text-sm text-muted-foreground">
                    {signup.email}
                  </bdi>
                </TableRowHeader>
                <TableCell>
                  <span className="block">{signup.businessName}</span>
                  <span className="block text-sm text-muted-foreground">{countryNames.of(signup.billingCountry) ?? signup.billingCountry}</span>
                </TableCell>
                <TableCell>{dateFormat.format(new Date(signup.createdAt))}</TableCell>
                <TableCell>{dateFormat.format(new Date(signup.expiresAt))}</TableCell>
                <TableCell className="text-end">{action(signup)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
