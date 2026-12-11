import { errorKeyOf } from "@orvia/api-client/form";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Input } from "@orvia/ui/ui/input";
import { Label } from "@orvia/ui/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableLoadingRows, TableRow, TableRowHeader } from "@orvia/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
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
  const { t, locale } = useT();
  const [typed, setTyped] = useState(email);
  const signups = useQuery(pendingSignupsQuery(email));
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const countryNames = new Intl.DisplayNames([locale], { type: "region" });

  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">{t("users.pending.title")}</h1>
        <p className="max-w-prose text-sm text-muted-foreground">{t("users.pending.description")}</p>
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
          <Label htmlFor="pending-email">{t("users.pending.email")}</Label>
          <Input id="pending-email" type="email" dir="ltr" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </div>
        <Button type="submit">{t("users.pending.search")}</Button>
      </form>

      {signups.isError && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(signups.error))}</AlertDescription>
        </Alert>
      )}

      {!email ? (
        <p className="text-sm text-muted-foreground">{t("users.pending.start")}</p>
      ) : signups.data?.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("users.pending.empty", { email })}</p>
      ) : (
        <Table aria-busy={signups.isPending || undefined}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("users.pending.column.person")}</TableHead>
              <TableHead>{t("users.pending.column.business")}</TableHead>
              <TableHead>{t("users.pending.column.created")}</TableHead>
              <TableHead>{t("users.pending.column.expires")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("users.pending.column.action")}</span>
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
