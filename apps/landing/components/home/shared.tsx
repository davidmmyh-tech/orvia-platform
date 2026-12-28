import type { Locale } from "@orvistra/content";
import type { LandingCopy, PlayingRole } from "@/copy";

export type SectionProps = { copy: LandingCopy; locale: Locale };

/** Everyone the Team chat hands work to (team-roles.md), in the order the page shows them. */
export const players: PlayingRole[] = ["social", "designer", "video", "web", "store", "product"];

/** Seven places round the mark's ring, in radians: the conductor's dot has the one at the top right (-45°), each player one of the rest, clockwise. */
export const ringAngle = (index: number) => ((-45 + ((index + 1) * 360) / 7) * Math.PI) / 180;

/**
 * The product panel is dark in both themes, like the product itself: these are the identity's
 * dark values (tokens.css, dark theme), written here once for every dark panel on the page.
 */
export const darkPanel = {
  ground: "border-[#262A40] bg-[#0F1222] text-[#F4F3FA]",
  row: "bg-[#1C2036]",
  muted: "text-[#A9ADC4]",
  live: "bg-[#3DD68C]",
} as const;

/** Status pills inside the dark panel: the dark theme's ok, info and warn tones. */
export const darkTone = {
  done: "bg-[#1F4D37] text-[#9BE8BE]",
  working: "bg-[#1C2C66] text-[#BFD0FF]",
  review: "bg-[#3D3208] text-[#FFD866]",
} as const;

export type DarkTone = keyof typeof darkTone;

/** The page's sections share one width and rhythm. */
export function Section({
  id,
  tinted = false,
  children,
}: {
  id?: string;
  /** A card-coloured band, to set a section apart from its neighbours. */
  tinted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={tinted ? "scroll-mt-24 border-y border-border bg-card" : "scroll-mt-24 border-t border-border"}>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 py-24 md:py-[104px]">{children}</div>
    </section>
  );
}

/** A section's eyebrow, title and subtitle. */
export function SectionHeading({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string }) {
  return (
    <div className="flex max-w-[680px] flex-col gap-3.5">
      {eyebrow && <span className="font-display text-[15px] font-bold text-brand-text">{eyebrow}</span>}
      <h2 className="font-display text-4xl font-bold leading-[1.15] text-balance md:text-[44px]">{title}</h2>
      {subtitle && <p className="text-lg leading-relaxed text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

/** A small icon on a soft tile, beside a point's title. */
export function IconTile({ icon: Icon }: { icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }> }) {
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-subtle text-brand-text">
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

/** A point: icon, title and a line of text. */
export function Point({ icon, title, body }: { icon: Parameters<typeof IconTile>[0]["icon"]; title: string; body: string }) {
  return (
    <div className="flex flex-col gap-3">
      <IconTile icon={icon} />
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="text-[15px] leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}
