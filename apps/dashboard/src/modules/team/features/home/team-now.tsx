import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { useQuery } from "@tanstack/react-query";
import { HomeEmpty, HomeFailed, HomeLink, HomeLoading, HomeSection } from "@/lib/home/home-parts";
import { useT } from "@/lib/i18n";
import { RoleTasks } from "../../shared/role-tasks";
import { teamQuery } from "../../shared/team-queries";

/**
 * On a workspace's home (workspace-home.md): each role of the team and where its tasks are, what
 * waits for the person first. Read again while anyone works (teamQuery). UI only.
 */
export function TeamNow({ workspaceId, className }: { workspaceId: string; className?: string }) {
  const { t } = useT();
  const team = useQuery(teamQuery(workspaceId));

  return (
    <HomeSection
      framed
      className={className}
      title={t("home.team.title")}
      action={
        <HomeLink to="/w/$workspaceId/team" params={{ workspaceId }}>
          {t("home.team.open")}
        </HomeLink>
      }
    >
      {team.isPending ? (
        <HomeLoading label={t("home.team.loading")} />
      ) : team.isError ? (
        <HomeFailed what={t("home.team.failed")} error={team.error} retry={() => void team.refetch()} />
      ) : team.data.roles.length === 0 ? (
        <HomeEmpty text={t("home.team.idle")} />
      ) : (
        <ul className="space-y-1">
          {team.data.roles.map((role) => {
            const busy = Object.values(role.tasks).some((n) => n > 0);
            return (
              <li key={role.id} className="flex min-h-12 items-center gap-3">
                <AgentAvatar id={role.id} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{t(`roles.${role.id}.name`)}</span>
                {busy ? <RoleTasks tasks={role.tasks} className="items-end! text-end" /> : <span className="text-xs text-muted-foreground">{t("home.team.idle")}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </HomeSection>
  );
}
