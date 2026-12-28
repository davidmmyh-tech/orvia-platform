import type { ReactNode } from "react";
import { Check } from "lucide-react";
import Link from "next/link";
import { Button } from "@orvistra/ui/ui/button";
import { darkPanel } from "./home/shared";
import styles from "./pricing-ticket.module.css";

/** How a ticket looks: the free start, a package, or the package staff highlight (dark in both themes, like the page's panels). */
export type TicketTone = "free" | "plain" | "star";

const tones: Record<TicketTone, { edge: string; body: string; stub: string; muted: string; check: string; button: string }> = {
  free: { edge: "[--edge:var(--border)]", body: "bg-card", stub: "bg-brand-yellow text-on-yellow", muted: "text-muted-foreground", check: "[--check:var(--color-brand-text)]", button: "bg-on-yellow text-white" },
  plain: { edge: "[--edge:var(--border)]", body: "bg-card", stub: "bg-subtle", muted: "text-muted-foreground", check: "[--check:var(--color-brand-text)]", button: "" },
  star: { edge: "[--edge:#262A40]", body: "bg-[#0F1222] text-[#F4F3FA]", stub: "bg-[#2F5BFF] text-white", muted: darkPanel.muted, check: "[--check:var(--color-brand-yellow)]", button: "bg-brand-yellow text-on-yellow" },
};

type Props = {
  tone: TicketTone;
  /** The only ticket of its row: the stub sits beside the body where there is room. */
  wide: boolean;
  name: string;
  description: string;
  sticker?: string | null;
  /** What it includes. */
  children: ReactNode;
  price: { amount: string; suffix: string; saving?: string | null } | null;
  /** The stub's button. The whole stub is its link; with no `href` (no plan can be bought now) the button is off and nothing on the stub can be pressed. */
  action: { label: string; href: string | null } | null;
};

/** One way in, as a ticket: what it is and includes on the body, the price and the button on the stub. */
export function PricingTicket({ tone, wide, name, description, sticker, children, price, action }: Props) {
  const look = tones[tone];
  const slip = (
    // The ring of a focused stub is drawn inside the slip: the slip's mask would cut one drawn around it.
    <div className={`${styles.slip} ${look.stub} flex flex-col justify-center gap-5 p-6 md:p-8 group-focus-visible:outline-2 group-focus-visible:-outline-offset-8 group-focus-visible:outline-current`}>
      {price && (
        <div className="flex flex-col items-start gap-2">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={styles.price}>
              <span key={price.amount} className="block font-display text-[42px] leading-[1.15] font-bold whitespace-nowrap">
                {price.amount}
              </span>
            </span>
            <span className="text-[15px] font-medium">{price.suffix}</span>
          </p>
          {price.saving && <span className="rounded-full bg-brand-yellow px-3 py-1 text-[13px] font-semibold text-on-yellow">{price.saving}</span>}
        </div>
      )}
      {action?.href && (
        <Button asChild className={`w-full group-hover:brightness-[0.88] ${look.button}`}>
          <span>{action.label}</span>
        </Button>
      )}
      {action && !action.href && (
        <Button disabled variant="outline" className="w-full">
          {action.label}
        </Button>
      )}
    </div>
  );
  return (
    <article className={`${styles.ticket} ${wide ? styles.wide : ""} ${look.edge}`}>
      <div className={`${styles.body} ${look.body} flex flex-col gap-7 p-6 md:p-8 ${wide ? "lg:flex-row lg:items-center lg:gap-12 lg:p-10" : ""}`}>
        <div className={`flex min-w-0 flex-1 flex-col gap-6 ${wide ? "lg:flex-row lg:items-center lg:gap-12" : ""}`}>
          <div className={`flex flex-col gap-2 ${wide ? "lg:w-[260px] lg:shrink-0" : ""}`}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h3 className="font-display text-[28px] leading-tight font-bold">{name}</h3>
              {sticker && <span className="-rotate-4 rounded-full bg-brand-yellow px-3 py-1 text-[13px] font-semibold text-on-yellow">{sticker}</span>}
            </div>
            <p className={`text-[15px] leading-relaxed ${look.muted}`}>{description}</p>
          </div>
          <div className={`min-w-0 flex-1 ${look.check}`}>{children}</div>
        </div>
      </div>
      {action?.href ? (
        <Link href={action.href} className={`${styles.stub} group outline-none`}>
          {slip}
        </Link>
      ) : (
        <div className={styles.stub}>{slip}</div>
      )}
    </article>
  );
}

/** One line of what a ticket includes; its check takes the ticket's colour. */
export function TicketLine({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-2.5 text-[15px]">
      <Check className="mt-0.5 size-4 shrink-0 text-(--check)" strokeWidth={2.5} aria-hidden="true" />
      {children}
    </li>
  );
}
