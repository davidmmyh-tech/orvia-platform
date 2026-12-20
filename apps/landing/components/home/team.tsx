import { Languages, MessagesSquare, ReceiptText, ShieldCheck } from "lucide-react";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import type { LandingRole, Principle } from "@/copy";
import { Point, Section, SectionHeading, type SectionProps } from "./shared";

/** The roles, by the part of the business they work on (team-roles.md). */
const groups: { key: "marketing" | "store"; roles: LandingRole[] }[] = [
  { key: "marketing", roles: ["strategist", "copywriter", "social", "designer"] },
  { key: "store", roles: ["web", "store", "product"] },
];

const principles: { key: Principle; icon: typeof ShieldCheck }[] = [
  { key: "approve", icon: ShieldCheck },
  { key: "cost", icon: ReceiptText },
  { key: "languages", icon: Languages },
  { key: "ask", icon: MessagesSquare },
];

export function Team({ copy }: SectionProps) {
  const { team } = copy;
  return (
    <Section id="team" tinted>
      <SectionHeading eyebrow={team.eyebrow} title={team.title} subtitle={team.subtitle} />

      <div className="flex flex-col gap-10">
        {groups.map((group) => (
          <div key={group.key} className="flex flex-col gap-4">
            <h3 className="font-display text-xl font-semibold">{team.groups[group.key]}</h3>
            <ul className={`grid gap-4 sm:grid-cols-2 ${group.roles.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
              {group.roles.map((role) => (
                <li key={role} className="flex flex-col gap-4 rounded-[20px] border border-border bg-background p-6">
                  <AgentAvatar id={role} size={52} />
                  <div className="flex flex-col gap-1.5">
                    <h4 className="font-display text-lg font-semibold">{copy.roles[role].name}</h4>
                    <p className="text-[15px] leading-relaxed text-muted-foreground">{copy.roles[role].summary}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-8 rounded-3xl border border-border bg-background p-8 md:p-10">
        <h3 className="font-display text-2xl font-semibold">{team.principlesTitle}</h3>
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {principles.map((item) => (
            <Point key={item.key} icon={item.icon} title={team.principles[item.key].title} body={team.principles[item.key].body} />
          ))}
        </div>
      </div>
    </Section>
  );
}
