import { Globe, Images, Languages, Palette, PencilLine, Search } from "lucide-react";
import type { StorePoint } from "@/copy";
import { templateCards } from "@/lib/templates";
import { Point, Section, SectionHeading, type SectionProps } from "./shared";
import { TemplateShowcase } from "./template-showcase";

const points: { key: StorePoint; icon: typeof Palette }[] = [
  { key: "brand", icon: Palette },
  { key: "languages", icon: Languages },
  { key: "domain", icon: Globe },
  { key: "pictures", icon: Images },
  { key: "search", icon: Search },
  { key: "editor", icon: PencilLine },
];

/** The store's templates, each shown by its own sample store, then what every store has. */
export function Store({ copy, locale }: SectionProps) {
  const { store } = copy;
  const cards = templateCards(locale);
  return (
    <Section id="store">
      <SectionHeading eyebrow={store.eyebrow} title={store.title} subtitle={store.subtitle} />
      <TemplateShowcase cards={cards} text={store.templates} locale={locale} />
      <div className="grid gap-10 border-t border-border pt-14 sm:grid-cols-2 lg:grid-cols-3">
        {points.map((item) => (
          <Point key={item.key} icon={item.icon} title={store.points[item.key].title} body={store.points[item.key].body} />
        ))}
      </div>
    </Section>
  );
}
