import { Languages, MousePointerClick, ReceiptText, ShieldCheck } from "lucide-react";
import type { Principle } from "@/copy";
import { Band } from "./band";
import { Point, Section, SectionHeading, type SectionProps } from "./shared";

const principles: { key: Principle; icon: typeof ShieldCheck }[] = [
  { key: "approve", icon: ShieldCheck },
  { key: "cost", icon: ReceiptText },
  { key: "languages", icon: Languages },
  { key: "direct", icon: MousePointerClick },
];

/** The roles the chat conducts, as a band the visitor can play, then the rules they all follow. */
export function Team({ copy }: SectionProps) {
  const { team } = copy;
  return (
    <Section id="team" tinted>
      <SectionHeading title={team.title} subtitle={team.subtitle} />
      <Band copy={copy} />
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {principles.map((item) => (
          <Point key={item.key} icon={item.icon} title={team.principles[item.key].title} body={team.principles[item.key].body} />
        ))}
      </div>
    </Section>
  );
}
