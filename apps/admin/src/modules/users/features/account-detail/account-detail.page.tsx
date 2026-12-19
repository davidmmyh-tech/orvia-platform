import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Table, TableBody, TableLoadingRows } from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AccountDetail } from "../../shared/account-detail";
import { customerAccountQuery } from "../../shared/customers-queries";

type Props = {
  accountId: string;
  /** Suspend or lift, for the active state. */
  suspensionAction: (suspended: boolean) => ReactNode;
  /** The account's billing section (billing module). */
  billing?: ReactNode;
};

/** One account, read-only except suspending. Staff admins only (the route and the API check). */
export function AccountDetailPage({ accountId, suspensionAction, billing }: Props) {
  const account = useQuery(customerAccountQuery(accountId));

  if (account.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(account.error)}</AlertDescription>
      </Alert>
    );
  }
  if (!account.data) {
    return (
      <Table aria-busy>
        <TableBody>
          <TableLoadingRows columns={3} />
        </TableBody>
      </Table>
    );
  }
  return (
    <div className="space-y-10">
      <AccountDetail account={account.data} suspensionAction={suspensionAction} />
      {billing}
    </div>
  );
}
