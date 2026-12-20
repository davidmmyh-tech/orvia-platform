import { FileText, Globe, Sparkles } from "lucide-react";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import type { LandingRole, SetupAction } from "@/copy";
import { IconTile, Section, SectionHeading, type SectionProps } from "./shared";

/**
 * Each one-click setup and who does it. One with no role is the product's own action:
 * the brief is drafted for the workspace (workspace-brief.md), publishing is a switch.
 */
const actions: { key: SetupAction; roles: LandingRole[]; icon?: typeof Sparkles }[] = [
  { key: "brief", roles: [], icon: FileText },
  { key: "campaign", roles: ["strategist"] },
  { key: "site", roles: ["web", "designer"] },
  { key: "products", roles: ["store"] },
  { key: "shots", roles: ["product"] },
  { key: "publish", roles: [], icon: Globe },
];

export function Setup({ copy }: SectionProps) {
  const { setup } = copy;
  return (
    <Section id="setup">
      <SectionHeading eyebrow={setup.eyebrow} title={setup.title} subtitle={setup.subtitle} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {actions.map((item) => (
          <li key={item.key} className="flex flex-col gap-4 rounded-[20px] border border-border bg-card p-6">
            <div className="flex items-center gap-3">
              {item.icon ? (
                <IconTile icon={item.icon} />
              ) : (
                <span className="flex -space-x-2 rtl:space-x-reverse">
                  {item.roles.map((role) => (
                    <AgentAvatar key={role} id={role} size={44} />
                  ))}
                </span>
              )}
              <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
                <Sparkles className="size-4 text-brand-text" aria-hidden />
                {setup.actions[item.key].action}
              </h3>
            </div>
            <p className="text-[15px] leading-relaxed text-muted-foreground">{setup.actions[item.key].body}</p>
            {item.roles.length > 0 && (
              <p className="mt-auto text-[13px] font-medium text-muted-foreground">
                {item.roles.map((role) => copy.roles[role].name).join(" · ")}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
