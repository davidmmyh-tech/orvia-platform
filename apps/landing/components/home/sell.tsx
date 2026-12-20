import { BadgePercent, Banknote, ChartNoAxesColumn, MessageCircle, PackageCheck, Share2 } from "lucide-react";
import { Badge } from "@orvistra/ui/ui/badge";
import type { OrderState, SellPoint } from "@/copy";
import { Point, Section, SectionHeading, type SectionProps } from "./shared";

const points: { key: SellPoint; icon: typeof Banknote }[] = [
  { key: "cod", icon: Banknote },
  { key: "whatsapp", icon: MessageCircle },
  { key: "discounts", icon: BadgePercent },
  { key: "orders", icon: PackageCheck },
  { key: "sales", icon: ChartNoAxesColumn },
  { key: "social", icon: Share2 },
];

/** The made-up orders list: each state in the tone the dashboard gives it (design skill, Status tones). */
const orders: { number: string; state: OrderState; tone: "warn" | "info" | "ok" }[] = [
  { number: "#1042", state: "received", tone: "warn" },
  { number: "#1041", state: "approved", tone: "info" },
  { number: "#1039", state: "shipped", tone: "info" },
  { number: "#1037", state: "delivered", tone: "ok" },
];

/** The made-up sales chart: this week's days beside the week before's, as shares of the tallest. */
const week = [
  [0.45, 0.35],
  [0.6, 0.4],
  [0.5, 0.55],
  [0.8, 0.5],
  [0.7, 0.6],
  [1, 0.65],
  [0.85, 0.7],
];

export function Sell({ copy }: SectionProps) {
  const { sell } = copy;
  return (
    <Section id="sell" tinted>
      <SectionHeading eyebrow={sell.eyebrow} title={sell.title} subtitle={sell.subtitle} />
      <div className="grid items-start gap-14 lg:grid-cols-[1fr_1.05fr]">
        <div className="grid gap-10 sm:grid-cols-2">
          {points.map((item) => (
            <Point key={item.key} icon={item.icon} title={sell.points[item.key].title} body={sell.points[item.key].body} />
          ))}
        </div>
        <OrdersMock mock={sell.mock} />
      </div>

      <div className="flex flex-col gap-4 rounded-3xl border border-border bg-background p-6 md:flex-row md:items-center md:gap-6">
        <Badge variant="off" className="self-start md:self-center">
          {sell.next.label}
        </Badge>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-muted-foreground">
          {sell.next.items.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-muted-foreground" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

/** The orders page and the sales chart, as the dashboard shows them. Decorative: hidden and inert. */
function OrdersMock({ mock }: { mock: SectionProps["copy"]["sell"]["mock"] }) {
  return (
    <div aria-hidden="true" inert className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-3xl border border-border bg-background">
        <div className="border-b border-border px-5 py-4 font-display text-lg font-semibold">{mock.title}</div>
        <ul>
          {orders.map((order) => (
            <li key={order.number} className="flex items-center gap-4 border-b border-border px-5 py-3.5 last:border-b-0">
              <span dir="ltr" className="font-semibold">
                {order.number}
              </span>
              <span className="flex-1 text-sm text-muted-foreground">{mock.payment}</span>
              <Badge variant={order.tone}>{mock.states[order.state]}</Badge>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-4 rounded-3xl border border-border bg-background p-5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-display text-lg font-semibold">{mock.sales}</span>
          <span className="text-[13px] text-muted-foreground">{mock.period}</span>
        </div>
        <div className="flex h-28 items-end gap-3">
          {week.map(([now, before], index) => (
            <div key={index} className="flex h-full flex-1 items-end gap-1">
              <span className="flex-1 rounded-t-md bg-skeleton" style={{ height: `${before! * 100}%` }} />
              <span className="flex-1 rounded-t-md bg-brand" style={{ height: `${now! * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
