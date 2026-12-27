import type { ReactNode } from "react";
import type { ShownPicture } from "../../kit/view-types.ts";

/**
 * What Premiere's pages are made of, all of it taken from the film they stand around: the light of
 * a projector, a wide still that fades into the dark, and facts set as end credits. In the store's
 * own colours: on the night by default, on the merchant's background where one is set.
 */

/** The width Premiere's pages keep. */
export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-5 sm:px-10 ${className}`}>{children}</div>;
}

export const pageTitle = "font-s-heading text-5xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-7xl";
export const sectionTitle = "font-s-heading text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-6xl";
/** The button that acts: the page's own light, as the ones over the film are. */
export const button = "inline-flex min-h-12 items-center justify-center rounded-store bg-s-ink px-7 font-medium text-s-bg transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current";
export const quietLink = "inline-flex min-h-11 items-center text-s-muted underline-offset-8 transition hover:text-s-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:pointer-events-none";

/** What a page opens on starts at the top of the screen, under the header, which has nothing behind it there. */
export const underBar = "-mt-14";

/** A projector's light falling from above. Decorative; what holds it is `relative isolate` and clips what leaves it. */
export function Beam() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[46rem] max-h-full [mask-image:linear-gradient(to_bottom,black,transparent_90%)]">
      <span className="absolute inset-0 bg-[conic-gradient(from_180deg_at_50%_-14rem,color-mix(in_oklab,var(--s-link)_26%,transparent),transparent_30deg_330deg,color-mix(in_oklab,var(--s-link)_26%,transparent))]" />
      <span className="absolute inset-0 bg-[conic-gradient(from_180deg_at_50%_-14rem,color-mix(in_oklab,var(--s-ink)_10%,transparent),transparent_13deg_347deg,color-mix(in_oklab,var(--s-ink)_10%,transparent))]" />
    </span>
  );
}

/**
 * How a page opens: its title over a wide still that fades into the page, or in the projector's
 * light where there is no picture. The page's own background comes up behind the words, so they
 * read over any picture.
 */
export function TitleCard({ title, line = null, still, tall = false }: { title: string; line?: ReactNode; still: ShownPicture | null; tall?: boolean }) {
  return (
    <section className={`${underBar} relative isolate flex flex-col justify-end overflow-hidden ${still ? (tall ? "min-h-[28rem] sm:min-h-[min(44rem,82svh)]" : "min-h-80 sm:min-h-[27rem]") : ""}`}>
      {still ? (
        <span aria-hidden className="absolute inset-0 -z-10">
          <img src={still.src} {...(still.srcSet ? { srcSet: still.srcSet, sizes: "100vw" } : {})} alt="" width={still.width ?? undefined} height={still.height ?? undefined} fetchPriority="high" className="h-full w-full object-cover" />
          <span className="absolute inset-0 bg-[linear-gradient(to_top,var(--s-bg)_4%,color-mix(in_srgb,var(--s-bg)_70%,transparent)_40%,transparent_75%),linear-gradient(to_bottom,color-mix(in_srgb,var(--s-bg)_70%,transparent),transparent_30%)]" />
        </span>
      ) : (
        <Beam />
      )}
      <Container className={`space-y-5 pb-10 sm:pb-14 ${still ? "pt-40" : "pt-32 sm:pt-40"}`}>
        <h1 className={`${pageTitle} max-w-4xl`}>{title}</h1>
        {line && <div className="max-w-xl text-lg sm:text-xl">{line}</div>}
      </Container>
    </section>
  );
}

/** The classes of a list set as end credits: what a thing is on one side of a centre line, what it says on the other. */
export const credits = {
  list: "mx-auto max-w-4xl space-y-4",
  row: "grid grid-cols-[2fr_3fr] gap-x-5 sm:grid-cols-2 sm:gap-x-10",
  label: "text-end text-s-muted",
  value: "min-w-0 font-medium break-words",
} as const;

export function Credits({ items, tight = false }: { items: ReadonlyArray<{ name: string; value: ReactNode }>; tight?: boolean }) {
  return (
    <dl className={tight ? "space-y-2" : credits.list}>
      {items.map((item) => (
        <div key={item.name} className={tight ? "grid grid-cols-2 gap-x-5" : credits.row}>
          <dt className={credits.label}>{item.name}</dt>
          <dd className={credits.value}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
