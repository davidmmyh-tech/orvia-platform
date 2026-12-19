import {
  Table,
  TableActions,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from "@orvistra/ui/ui/table";
import { Badge } from "@orvistra/ui/ui/badge";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import type { Workspace } from "../../shared/account.service";

type Props = {
  workspaces: Workspace[];
  /** The add button and dialog. */
  add: ReactNode;
  /** Actions for one workspace row. */
  actions: (workspace: Workspace) => ReactNode;
};

/** The account's workspaces. The admin only (the route and the API check). The list comes from `me`. */
export function WorkspacesPage({ workspaces, add, actions }: Props) {
  const { t } = useT();
  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold">{t("account.workspaces.title")}</h1>
          <p className="max-w-prose text-sm text-muted-foreground">
            {t("account.workspaces.description")}
          </p>
        </div>
        {add}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("account.workspaces.column.name")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("account.workspaces.column.actions")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {workspaces.map((workspace) => (
            <TableRow key={workspace.id}>
              <TableRowHeader>
                <span className="font-semibold">{workspace.name}</span>
                {workspace.locked && (
                  <Badge variant="warn" className="ms-2">
                    {t("account.workspaces.locked")}
                  </Badge>
                )}
              </TableRowHeader>
              <TableCell>
                <TableActions>{actions(workspace)}</TableActions>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {workspaces.some((workspace) => workspace.locked) && (
        <p className="text-sm text-muted-foreground">{t("account.workspaces.lockedNote")}</p>
      )}
      {workspaces.length === 1 && (
        <p className="text-sm text-muted-foreground">{t("account.delete.lastNote")}</p>
      )}
    </section>
  );
}
