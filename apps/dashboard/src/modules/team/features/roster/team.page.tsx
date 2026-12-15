import { PageLoader } from "@orvia/ui/app/loader";
import { AgentAvatar } from "@orvia/ui/app/agent-avatar";
import { Alert, AlertDescription, AlertTitle } from "@orvia/ui/ui/alert";
import { Badge } from "@orvia/ui/ui/badge";
import { Button } from "@orvia/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { UserMinus, UserPlus } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useTeam } from "./use-team";

/**
 * Your team (team-roles.md): every role with what it does, and whether this workspace hired it.
 * The owner and admins hire and let go; a member reads. UI only; see useTeam.
 */
export function TeamPage({ workspaceId }: { workspaceId: string }) {
  const { t, locale } = useT();
  const { team, hire, letGo, changing, error } = useTeam(workspaceId);

  if (team.isPending) return <PageLoader />;
  if (team.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t("team.loadFailed")}
          <Button variant="outline" size="sm" onClick={() => void team.refetch()}>
            {t("team.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const { canHire, roles } = team.data;
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", numberingSystem: "latn" });

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("team.title")}</h1>
        <p className="max-w-2xl text-muted-foreground">
          {t(canHire ? "team.intro" : "team.intro.member")}
        </p>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{t(`error.${error}` as never)}</AlertDescription>
        </Alert>
      )}

      <ul aria-label={t("team.roles")} className="grid gap-4 md:grid-cols-2">
        {roles.map((role) => {
          const name = t(`roles.${role.id}.name`);
          const date = role.hiredAt ? dates.format(new Date(role.hiredAt)) : "";
          return (
            <li key={role.id} className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
              <div className="flex items-start gap-3.5">
                <AgentAvatar id={role.id} size={44} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">{name}</h2>
                    <Badge variant={role.hired ? "ok" : "off"}>
                      {t(role.hired ? "team.hired" : "team.notHired")}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{t(`roles.${role.id}.summary`)}</p>
                </div>
              </div>
              {(role.hired || canHire) && (
                <div className="mt-auto flex min-h-9 flex-wrap items-center justify-between gap-3">
                  <p className="text-[13px] text-muted-foreground">
                    {role.hired &&
                      (role.hiredByName
                        ? t("team.hired.by", { name: role.hiredByName, date })
                        : t("team.hired.on", { date }))}
                  </p>
                  {canHire &&
                    (role.hired ? (
                      <Button
                        variant="outline"
                        size="sm"
                        loading={changing === role.id}
                        disabled={changing !== null && changing !== role.id}
                        aria-label={t("team.letGo.role", { role: name })}
                        onClick={() => letGo(role.id)}
                      >
                        <UserMinus aria-hidden />
                        {t("team.letGo")}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        loading={changing === role.id}
                        disabled={changing !== null && changing !== role.id}
                        aria-label={t("team.hire.role", { role: name })}
                        onClick={() => hire(role.id)}
                      >
                        <UserPlus aria-hidden />
                        {t("team.hire")}
                      </Button>
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Alert>
        <AlertTitle>{t("team.analysis.title")}</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t("team.analysis.body")}
          <Button asChild variant="outline" size="sm">
            <Link to="/w/$workspaceId/campaigns" params={{ workspaceId }}>
              {t("team.analysis.open")}
            </Link>
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
