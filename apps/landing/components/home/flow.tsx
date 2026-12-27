import type { FlowStep } from "@/copy";
import { Section, SectionHeading, type SectionProps } from "./shared";

/** The three things the person does. Whose words each example is decides its side and colour. */
const steps: { key: FlowStep; from: "you" | "team" }[] = [
  { key: "brief", from: "you" },
  { key: "ask", from: "you" },
  { key: "approve", from: "team" },
];

export function Flow({ copy }: SectionProps) {
  const { how } = copy;
  return (
    <Section id="how">
      <SectionHeading title={how.title} subtitle={how.subtitle} />
      <ol className="grid gap-x-8 gap-y-12 lg:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.key} className="flex flex-col gap-5">
            <div className="flex min-h-[150px] flex-col justify-end rounded-[20px] border border-border bg-card p-5">
              <p
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
                  step.from === "you" ? "self-end rounded-ee-md bg-brand text-white" : "self-start rounded-es-md bg-subtle"
                }`}
              >
                {how.steps[step.key].example}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-xl font-semibold">
                <span className="text-brand-text">{index + 1}.</span> {how.steps[step.key].title}
              </h3>
              <p className="text-[15px] leading-relaxed text-muted-foreground">{how.steps[step.key].body}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
