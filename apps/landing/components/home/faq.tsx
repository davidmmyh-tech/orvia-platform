import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@orvistra/ui/ui/accordion";
import type { SectionProps } from "./shared";

export function Faq({ copy }: SectionProps) {
  const { faq } = copy;
  return (
    <section id="faq" className="scroll-mt-24 border-t border-border">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-24 md:py-[104px] lg:grid-cols-[1fr_1.6fr]">
        <h2 className="font-display text-4xl font-bold leading-[1.15] md:text-[44px]">{faq.title}</h2>
        <Accordion type="single" collapsible className="border-t border-border">
          {faq.items.map((item, index) => (
            <AccordionItem key={index} value={String(index)} className="border-border">
              <AccordionTrigger className="py-5 font-display text-lg font-semibold hover:no-underline">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-base leading-relaxed text-muted-foreground">{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
