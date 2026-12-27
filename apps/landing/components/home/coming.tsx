import { CreditCard, MessageCircle, ShoppingBag, Truck } from "lucide-react";
import type { ComingItem } from "@/copy";
import { darkPanel, type SectionProps } from "./shared";

/** What the dashboard marks "Soon" (its Coming soon group), in the same order. */
const items: { key: ComingItem; icon: typeof Truck }[] = [
  { key: "messages", icon: MessageCircle },
  { key: "payment", icon: CreditCard },
  { key: "couriers", icon: Truck },
  { key: "marketplaces", icon: ShoppingBag },
];

/** What is planned, apart from what works today. No dates are promised. */
export function Coming({ copy }: SectionProps) {
  const { coming } = copy;
  return (
    <section id="coming" className="scroll-mt-24 border-t border-border">
      <div className="mx-auto max-w-[1200px] px-6 py-24 md:py-[104px]">
        <div className="flex flex-col gap-10 rounded-3xl bg-brand-yellow p-6 text-on-yellow md:p-12">
          <div className="grid items-end gap-x-12 gap-y-4 lg:grid-cols-[7fr_5fr]">
            <h2 className="font-display text-4xl font-bold leading-[1.08] text-balance md:text-[56px]">{coming.title}</h2>
            <p className="text-lg leading-relaxed">{coming.subtitle}</p>
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {items.map(({ key, icon: Icon }) => (
              <li key={key} className={`flex flex-col gap-10 rounded-[20px] border p-6 md:p-7 ${darkPanel.ground}`}>
                <div className="flex items-center justify-between">
                  <Icon className="size-9 text-brand-yellow" strokeWidth={1.75} aria-hidden />
                  <span className="rounded-full border border-[#3A3F5C] px-3 py-1 text-[13px] font-semibold">{coming.soon}</span>
                </div>
                <div className="flex flex-col gap-2">
                  <h3 className="font-display text-2xl font-semibold">{coming.items[key].title}</h3>
                  <p className={`text-[15px] leading-relaxed ${darkPanel.muted}`}>{coming.items[key].body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
