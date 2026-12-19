/** The dialog that renames a workspace, opened from its row. */
import { TableAction } from "@orvistra/ui/ui/table";
import { Pencil } from "lucide-react";
import { useT } from "@/lib/i18n";
import { refreshAccount } from "../../shared/account-queries";
import { renameWorkspace, type Workspace } from "../../shared/account.service";
import { WorkspaceNameDialog } from "../../shared/workspace-name.dialog";

export function RenameWorkspaceDialog({ workspace }: { workspace: Workspace }) {
  const { t } = useT();
  return (
    <WorkspaceNameDialog
      trigger={
        <TableAction label={t("account.rename.open", { name: workspace.name })}>
          <Pencil aria-hidden />
        </TableAction>
      }
      title={t("account.rename.title", { name: workspace.name })}
      submitLabel={t("account.rename.submit")}
      initialName={workspace.name}
      save={async (name) => {
        await renameWorkspace(workspace.id, name);
        await refreshAccount(workspace.accountId);
      }}
    />
  );
}
