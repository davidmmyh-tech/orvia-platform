import type { FlowStep } from "@/copy";
import { Section, SectionHeading, type SectionProps } from "./shared";

/** The flow, in order, and which part of the business each step belongs to. */
const steps: { key: FlowStep; stage: "marketing" | "store" | "sales" }[] = [
  { key: "brief", stage: "marketing" },
  { key: "make", stage: "marketing" },
  { key: "post", stage: "marketing" },
  { key: "store", stage: "store" },
  { key: "sell", stage: "sales" },
];

export function Flow({ copy }: SectionProps) {
  const { how } = copy;
  return (
    <Section id="how">
      <SectionHeading eyebrow={how.eyebrow} title={how.title} subtitle={how.subtitle} />
      <ol className="grid gap-10 md:grid-cols-2 lg:grid-cols-5 lg:gap-6">
        {steps.map((step, index) => (
          <li key={step.key} className="flex flex-col gap-3 border-t-2 border-brand pt-5">
            <span className="flex items-center justify-between gap-2">
              <span className="font-display text-[15px] font-bold text-brand-text">{String(index + 1).padStart(2, "0")}</span>
              <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {how.stages[step.stage]}
              </span>
            </span>
            <h3 className="font-display text-xl font-semibold">{how.steps[step.key].title}</h3>
            <p className="text-[15px] leading-relaxed text-muted-foreground">{how.steps[step.key].body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
