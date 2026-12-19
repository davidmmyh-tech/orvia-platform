import { Button } from "@orvistra/ui/ui/button";
import { Plus } from "lucide-react";
import { useT } from "@/lib/i18n";
import { refreshAccount } from "../../shared/account-queries";
import { createWorkspace } from "../../shared/account.service";
import { WorkspaceNameDialog } from "../../shared/workspace-name.dialog";

/** Adds a workspace. Open state comes from the page (`?add`, which the workspace menu links to). */
export function AddWorkspaceDialog({
  accountId,
  open,
  onOpenChange,
}: {
  accountId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useT();
  return (
    <WorkspaceNameDialog
      trigger={
        <Button>
          <Plus aria-hidden />
          {t("account.add.open")}
        </Button>
      }
      title={t("account.add.title")}
      description={t("account.add.description")}
      submitLabel={t("account.add.submit")}
      initialName=""
      open={open}
      onOpenChange={onOpenChange}
      save={async (name) => {
        await createWorkspace(accountId, name);
        await refreshAccount(accountId);
      }}
    />
  );
}
