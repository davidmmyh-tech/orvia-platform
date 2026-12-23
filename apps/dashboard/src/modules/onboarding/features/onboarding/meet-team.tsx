import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { useT } from "@/lib/i18n";
import { ROLE_IDS } from "@/lib/roles/role-ids";

/** Onboarding's first step: who is on the team and how working with them goes. Markup only. */
export function MeetTeam({ workspaceName }: { workspaceName: string }) {
  const { t } = useT();
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-semibold">{t("onboarding.team.title")}</h1>
        <p className="max-w-prose text-muted-foreground">{t("onboarding.team.intro", { workspace: workspaceName })}</p>
      </header>
      <section aria-labelledby="onboarding-how" className="space-y-3">
        <h2 id="onboarding-how" className="text-lg font-semibold">
          {t("onboarding.team.how")}
        </h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {(["ask", "make", "approve"] as const).map((part, i) => (
            <li key={part} className="flex gap-3 rounded-2xl border border-border p-4">
              <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-subtle text-[13px] font-semibold tabular-nums">
                {i + 1}
              </span>
              <span>{t(`onboarding.team.how.${part}`)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="onboarding-roles" className="space-y-3">
        <h2 id="onboarding-roles" className="text-lg font-semibold">
          {t("onboarding.team.roles")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {ROLE_IDS.map((id) => (
            <li key={id} className="flex gap-3 rounded-2xl border border-border p-4">
              <AgentAvatar id={id} size={40} />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">{t(`roles.${id}.name`)}</p>
                <p className="text-[13px] text-muted-foreground">{t(`roles.${id}.summary`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
