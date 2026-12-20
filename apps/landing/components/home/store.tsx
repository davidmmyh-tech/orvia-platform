import { Coffee, Contrast, Images, Languages, Palette, PencilLine, Search, ShoppingBag, ShoppingBasket } from "lucide-react";
import type { StorePoint } from "@/copy";
import { Point, Section, SectionHeading, type SectionProps } from "./shared";

const points: { key: StorePoint; icon: typeof Palette }[] = [
  { key: "brand", icon: Palette },
  { key: "languages", icon: Languages },
  { key: "readable", icon: Contrast },
  { key: "pictures", icon: Images },
  { key: "search", icon: Search },
  { key: "editor", icon: PencilLine },
];

/** A picture's place on the made-up store's product cards. */
const productIcons = [ShoppingBag, Coffee, ShoppingBasket];

export function Store({ copy }: SectionProps) {
  const { store } = copy;
  return (
    <Section id="store">
      <SectionHeading eyebrow={store.eyebrow} title={store.title} subtitle={store.subtitle} />
      <div className="grid items-start gap-14 lg:grid-cols-[1.05fr_1fr]">
        <StoreMock mock={store.mock} />
        <div className="grid gap-10 sm:grid-cols-2">
          {points.map((item) => (
            <Point key={item.key} icon={item.icon} title={store.points[item.key].title} body={store.points[item.key].body} />
          ))}
        </div>
      </div>
    </Section>
  );
}

/** A made-up store as a template draws it. Decorative: hidden from assistive tech and inert. */
function StoreMock({ mock }: { mock: SectionProps["copy"]["store"]["mock"] }) {
  return (
    <div aria-hidden="true" inert className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-3.5">
        <span className="size-2.5 rounded-full bg-skeleton" />
        <span className="size-2.5 rounded-full bg-skeleton" />
        <span className="size-2.5 rounded-full bg-skeleton" />
        <span className="ms-3 h-6 flex-1 rounded-lg bg-subtle" />
      </div>

      <div className="flex flex-col gap-5 p-5">
        <div className="flex items-center justify-between">
          <span className="font-display text-lg font-bold">{mock.name}</span>
          <span className="flex gap-4 text-[13px] text-muted-foreground">
            {mock.menu.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </span>
        </div>

        <div className="flex flex-col items-start gap-4 rounded-2xl bg-brand-deep p-7 text-white">
          <span className="max-w-[280px] font-display text-2xl font-bold leading-tight">{mock.headline}</span>
          <span className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand-deep">{mock.shop}</span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {mock.products.map((product, index) => {
            const Icon = productIcons[index % productIcons.length]!;
            return (
              <div key={product} className="flex flex-col gap-2">
                <span className="grid aspect-square place-items-center rounded-xl bg-subtle text-muted-foreground">
                  <Icon className="size-7" />
                </span>
                <span className="text-[13px] font-semibold">{product}</span>
                <span className="h-2.5 w-12 rounded-full bg-skeleton" />
              </div>
            );
          })}
        </div>

        <div className="border-t border-border pt-3 text-center text-xs text-muted-foreground">{mock.footer}</div>
      </div>
    </div>
  );
}
