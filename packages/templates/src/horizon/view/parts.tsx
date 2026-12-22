import type { ReactNode } from "react";
import type { Localized } from "../../kit/localized.ts";
import { textIn } from "../../kit/localized.ts";
import { Picture } from "../../kit/parts.tsx";
import type { ShownPicture, ViewProps } from "../../kit/view-types.ts";
import type { HorizonSettings } from "../schema.ts";

/**
 * The pieces Horizon's pages share: its width, its type and its buttons. Titles are in widely
 * spaced capitals where the language has capitals; Arabic keeps its letters joined, so it is never
 * spaced out.
 */
export type Props = ViewProps<HorizonSettings>;

/** A setting's text in the page's language. */
export const sayIn =
  ({ language, facts }: Pick<Props, "language" | "facts">) =>
  (value: Localized) =>
    textIn(value, language, facts.defaultLanguage);

/** The opening's sky, which every other page's band is drawn in. */
export const skyOf = ({ settings, picture }: Pick<Props, "settings" | "picture">) => picture(settings.home.hero.picture);

/** A small label: capitals, spaced. */
export const label = "text-xs font-medium uppercase tracking-[0.22em] rtl:tracking-normal";
/** A title in Horizon's type. */
export const display = "font-s-heading font-normal uppercase tracking-[0.1em] text-balance rtl:tracking-normal [overflow-wrap:anywhere]";
/** A page's main title. */
export const pageTitle = `${display} text-3xl leading-tight sm:text-5xl`;
/** A section's title. */
export const sectionTitle = `${display} text-2xl leading-tight sm:text-4xl`;

/** The width Horizon's pages keep. */
export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-12 ${className}`}>{children}</div>;
}

/** A small spaced label over a title, in the accent of links. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className={`${label} text-s-link`}>{children}</p>;
}

/** A link that looks like Horizon's button: light on the night, or a line around its words. A real link, so it works with no script. */
export function HorizonButton({ href, children, tone = "light", external = {} }: { href: string; children: ReactNode; tone?: "light" | "line"; external?: { target?: string; rel?: string } }) {
  const tones = {
    light: "bg-s-ink text-s-bg hover:bg-s-link hover:text-s-bg",
    line: "text-s-ink ring-1 ring-s-ink/30 hover:bg-s-ink hover:text-s-bg",
  };
  return (
    <a
      href={href}
      {...external}
      className={`inline-flex min-h-12 items-center justify-center rounded-store px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] transition-colors duration-200 rtl:text-sm rtl:tracking-normal focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-link ${tones[tone]}`}
    >
      {children}
    </a>
  );
}

/** Corner marks around a frame, like a viewfinder's. Drawn in the colour of the text around them. */
export function Brackets({ className = "" }: { className?: string }) {
  const corner = "absolute size-3.5 border-current sm:size-4";
  return (
    <span aria-hidden className={`pointer-events-none absolute ${className}`}>
      <span className={`${corner} start-0 top-0 border-s border-t`} />
      <span className={`${corner} end-0 top-0 border-e border-t`} />
      <span className={`${corner} start-0 bottom-0 border-s border-b`} />
      <span className={`${corner} end-0 bottom-0 border-e border-b`} />
    </span>
  );
}

/** The glow of a horizon at the foot of a section, in the store's link colour. */
export function Glow({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 flex justify-center ${className}`}>
      <span className="size-[120vw] shrink-0 translate-y-[62%] rounded-full bg-[radial-gradient(circle_at_50%_30%,color-mix(in_srgb,var(--s-link)_42%,transparent),color-mix(in_srgb,var(--s-link)_7%,transparent)_55%,transparent_70%)] sm:size-[90vw]" />
    </span>
  );
}

/** A few fixed stars, the same on every visit: the night where there is no picture of it. */
const STARS = Array.from({ length: 56 }, (_, index) => ({ x: (index * 173) % 1000, y: (index * 97) % 560, r: index % 7 === 0 ? 1.6 : 0.8, o: 0.2 + ((index * 37) % 50) / 100 }));

export function Stars({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice" className={`pointer-events-none absolute inset-0 h-full w-full text-s-ink ${className}`}>
      {STARS.map((star, index) => (
        <circle key={index} cx={star.x} cy={star.y} r={star.r} fill="currentColor" opacity={star.o} />
      ))}
    </svg>
  );
}

/**
 * The curve of a horizon: the page's ground rising in a wide arc over the sky above it, its edge lit
 * in the link colour. Laid at the foot of a positioned block.
 */
export function HorizonArc({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 flex h-16 justify-center overflow-hidden sm:h-24 ${className}`}>
      <span className="absolute top-0 h-[60rem] w-[260%] shrink-0 rounded-[100%] border-t border-s-link/60 bg-s-bg shadow-[0_-1px_48px_-4px_color-mix(in_srgb,var(--s-link)_55%,transparent)] sm:w-[180%]" />
    </span>
  );
}

/**
 * How every page but the home page opens: a band of the store's night (the opening's sky when it has
 * one, faded, else stars and a glow), its words in the middle, and the ground curving up at its foot.
 */
export function NightBand({ sky, eyebrow, title, children, tall = false }: { sky: ShownPicture | null; eyebrow?: ReactNode; title: ReactNode; children?: ReactNode; tall?: boolean }) {
  return (
    <section className="relative isolate overflow-hidden bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--s-bg)_55%,black),var(--s-bg))]">
      {sky ? (
        <div aria-hidden className="absolute inset-0 -z-10 opacity-55 [mask-image:linear-gradient(to_bottom,black_25%,transparent_95%)]">
          <Picture picture={sky} eager sizes="100vw" />
        </div>
      ) : (
        <>
          <Stars className="-z-10 [mask-image:linear-gradient(to_bottom,black_30%,transparent_90%)]" />
          <Glow className="-z-10 opacity-70" />
        </>
      )}
      <Container className={`flex flex-col items-center gap-5 pt-16 text-center sm:pt-24 ${tall ? "min-h-[46svh] justify-center pb-28 sm:pb-36" : "pb-24 sm:pb-32"}`}>
        {eyebrow && <p className={`${label} text-s-link`}>{eyebrow}</p>}
        <h1 className={`${display} max-w-4xl text-4xl leading-[1.05] sm:text-6xl`}>{title}</h1>
        {children}
      </Container>
      <HorizonArc />
    </section>
  );
}

/**
 * Where a product has no picture (a store may publish one with none): a dim moon with the first
 * letter of its name, in the night's own light rather than a block of colour.
 */
export function NightPlaceholder({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <div aria-hidden className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_70%_55%_at_50%_42%,color-mix(in_srgb,var(--s-link)_14%,transparent),transparent_75%)]">
      <span className={`absolute rounded-full bg-[radial-gradient(circle_at_35%_35%,color-mix(in_srgb,var(--s-ink)_22%,transparent),color-mix(in_srgb,var(--s-link)_10%,transparent))] shadow-[0_0_60px_color-mix(in_srgb,var(--s-link)_22%,transparent)] ${small ? "size-10" : "aspect-square w-[42%] max-w-56"}`} />
      <span className={`relative font-s-heading uppercase text-s-ink/45 ${small ? "text-lg" : "text-5xl sm:text-6xl"}`}>{[...name.trim()][0] ?? ""}</span>
    </div>
  );
}

/** Two numbers wide: 01, 02… */
export const numbered = (index: number): string => String(index + 1).padStart(2, "0");
