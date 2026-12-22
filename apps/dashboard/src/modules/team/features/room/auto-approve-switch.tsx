import { errorKeyOf } from "@orvistra/api-client/form";
import { Switch } from "@orvistra/ui/ui/switch";
import { useT } from "@/lib/i18n";
import type { TeamRole } from "../../shared/team.service";
import { useAutoApprove } from "./use-auto-approve";

/**
 * A role's auto-approve (team-roles.md, Auto-approve): its drafts approved as soon as they are
 * ready, in the name of who switched it on. The owner and admins switch it; others read it. Says
 * what it means for this role. UI only; see useAutoApprove.
 */
export function AutoApproveSwitch({ workspaceId, role, canChange }: { workspaceId: string; role: TeamRole; canChange: boolean }) {
  const { t } = useT();
  const auto = useAutoApprove(workspaceId, role.id);
  if (role.autoApprove === null) return null;
  const id = `auto-approve-${role.id}`;
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {t("team.auto.label")}
        </label>
        <Switch id={id} checked={role.autoApprove} disabled={!canChange || auto.pending} onCheckedChange={auto.set} aria-describedby={`${id}-hint`} />
      </div>
      <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
        {t(role.id === "social" ? "team.auto.hint.social" : role.id === "store" ? "team.auto.hint.store" : "team.auto.hint")}
        {!canChange && ` ${t("team.auto.managers")}`}
      </p>
      {auto.error != null && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {t(errorKeyOf(auto.error))}
        </p>
      )}
    </div>
  );
}
