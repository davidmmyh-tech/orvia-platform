import { errorText } from "@/lib/error-text";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { type StaffAccount, staffListQuery } from "../../shared/staff-query";
import { STAFF_ROLE_LABELS } from "../../shared/staff-roles";

type Props = {
  currentStaffId: string;
  /** Shown beside the title, e.g. the create button. */
  toolbar?: ReactNode;
  /** Actions for one account. */
  rowActions?: (account: StaffAccount, isSelf: boolean) => ReactNode;
};

/** Every staff account, oldest first. Admin only (the route and the API both check). */
export function StaffListPage({ currentStaffId, toolbar, rowActions }: Props) {
  const locale = "en";
  const staff = useQuery(staffListQuery);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">Staff</h1>
          <p className="text-sm text-muted-foreground">Create accounts here, then pass the username and password on to each person directly.</p>
        </div>
        {toolbar}
      </div>

      {staff.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorText(staff.error)}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={staff.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Username</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last sign-in</TableHead>
            <TableHead className="text-end">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {staff.isPending && <TableLoadingRows columns={6} />}
          {staff.data?.map((account) => {
            const isSelf = account.id === currentStaffId;
            return (
              <TableRow key={account.id}>
                <TableRowHeader>
                  <span className="font-semibold">{account.displayName}</span>
                  {isSelf && <span className="ms-1 text-muted-foreground">(you)</span>}
                </TableRowHeader>
                <TableCell dir="ltr" className="text-start font-mono text-sm">
                  {account.username}
                </TableCell>
                <TableCell>{STAFF_ROLE_LABELS[account.role]}</TableCell>
                <TableCell>
                  <Badge variant={account.active ? "ok" : "off"}>
                    {(account.active ? "Active" : "Disabled")}
                  </Badge>
                </TableCell>
                <TableCell>
                  {account.lastLoginAt
                    ? dateFormat.format(new Date(account.lastLoginAt))
                    : "Never"}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">{rowActions?.(account, isSelf)}</div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}
