import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableLoadingRows,
  TableRow,
  TableRowHeader,
} from "@orvia/ui/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorKeyOf } from "@orvia/api-client/form";
import { useT } from "@/lib/i18n";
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
  const { t, locale } = useT();
  const staff = useQuery(staffListQuery);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">{t("staff.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("staff.description")}</p>
        </div>
        {toolbar}
      </div>

      {staff.isError && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKeyOf(staff.error))}</AlertDescription>
        </Alert>
      )}

      <Table aria-busy={staff.isPending || undefined}>
        <TableHeader>
          <TableRow>
            <TableHead>{t("staff.column.name")}</TableHead>
            <TableHead>{t("staff.column.username")}</TableHead>
            <TableHead>{t("staff.column.role")}</TableHead>
            <TableHead>{t("staff.column.status")}</TableHead>
            <TableHead>{t("staff.column.lastSignIn")}</TableHead>
            <TableHead className="text-end">{t("staff.column.actions")}</TableHead>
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
                  {isSelf && <span className="ms-1 text-muted-foreground">{t("staff.you")}</span>}
                </TableRowHeader>
                <TableCell dir="ltr" className="text-start font-mono text-sm">
                  {account.username}
                </TableCell>
                <TableCell>{t(STAFF_ROLE_LABELS[account.role])}</TableCell>
                <TableCell>
                  <Badge variant={account.active ? "ok" : "off"}>
                    {t(account.active ? "staff.status.active" : "staff.status.disabled")}
                  </Badge>
                </TableCell>
                <TableCell>
                  {account.lastLoginAt
                    ? dateFormat.format(new Date(account.lastLoginAt))
                    : t("staff.never")}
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
