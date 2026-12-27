import { ScrollFilm } from "../../kit/motion/scroll-film.tsx";
import { ScrollScene } from "../../kit/motion/scroll-scene.tsx";
import type { SceneWindow } from "../../kit/motion/scene-math.ts";
import type { ShownPicture, ShownVideo } from "../../kit/view-types.ts";
import { DARK } from "./chrome.tsx";

/** Something told over the film. */
export interface Beat {
  title: string;
  text: string;
}

/** The part of the scroll the beats share, between the title leaving and the price coming. */
const TOLD: SceneWindow = [0.16, 0.82];
/** How much of the scroll a beat takes to come, and to leave. */
const FADE = 0.045;

/** Each part's window of the scene. `gone` and `here` carry what cannot be read off the screen, so a link that is not seen is not pressed. */
export function openingSteps(beats: number): Record<string, SceneWindow> {
  const each = (TOLD[1] - TOLD[0]) / Math.max(1, beats);
  const told = Array.from({ length: beats }, (_, index): Array<[string, SceneWindow]> => {
    const from = TOLD[0] + index * each;
    return [
      [`in${String(index + 1)}`, [from, from + FADE]],
      [`out${String(index + 1)}`, [from + each - FADE, from + each]],
    ];
  });
  return { leave: [0.08, 0.14], gone: [0.14, 0.145], ...Object.fromEntries(told.flat()), here: [0.845, 0.85], end: [0.85, 0.91] };
}

// Written whole, a class for each: the style sheet is made from the classes the source names.
const TALL = ["group-data-[scene=live]/film:h-[260svh]", "group-data-[scene=live]/film:h-[320svh]", "group-data-[scene=live]/film:h-[400svh]", "group-data-[scene=live]/film:h-[480svh]", "group-data-[scene=live]/film:h-[560svh]"];
const TOLD_CLASS = [
  "opacity-[calc(var(--in1,1)*(1-var(--out1,0)))] group-data-[scene=live]/film:translate-y-[calc((1-var(--in1,1)-var(--out1,0))*1.5rem)]",
  "opacity-[calc(var(--in2,1)*(1-var(--out2,0)))] group-data-[scene=live]/film:translate-y-[calc((1-var(--in2,1)-var(--out2,0))*1.5rem)]",
  "opacity-[calc(var(--in3,1)*(1-var(--out3,0)))] group-data-[scene=live]/film:translate-y-[calc((1-var(--in3,1)-var(--out3,0))*1.5rem)]",
  "opacity-[calc(var(--in4,1)*(1-var(--out4,0)))] group-data-[scene=live]/film:translate-y-[calc((1-var(--in4,1)-var(--out4,0))*1.5rem)]",
];
const SIDES = "px-5 sm:px-10 lg:px-16";
const PAD = `${SIDES} pb-[max(2.5rem,env(safe-area-inset-bottom))]`;
const button = "inline-flex min-h-12 items-center justify-center rounded-store bg-[#f3f3f5] px-7 font-medium text-[#0b0c10] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current";

/**
 * The opening: a film of the product that fills the screen and is played by the scroll, with the
 * title, the beats and the price told over it. With no film the picture fills the screen and comes
 * a little closer; with neither, the words stand on the dark. A page with no script shows the
 * first picture with the title on it, and the beats and the price after it, all readable.
 */
export function Opening({ title, line, beats, film, phone, picture, product, buyLabel, contact }: { title: string; line: string; beats: Beat[]; film: ShownVideo | null; phone: ShownVideo | null; picture: ShownPicture | null; product: { name: string; price: string | null } | null; buyLabel: string; contact: { href: string; label: string } }) {
  const shown = film ?? phone;
  const words = (
    <div className="max-w-[34rem] space-y-4 text-pretty lg:max-w-[27vw]">
      <h1 id="opening-title" className="font-s-heading text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-7xl lg:text-6xl xl:text-7xl 2xl:text-8xl">
        {title}
      </h1>
      {line && <p className="max-w-md text-lg opacity-85 sm:text-xl">{line}</p>}
      <p className="pt-2">
        <a href={product ? "#buy" : contact.href} className={button}>
          {product ? buyLabel : contact.label}
        </a>
      </p>
    </div>
  );
  // Nothing to move: the words alone, on the dark.
  if (!shown && !picture)
    return (
      <section aria-labelledby="opening-title" className={`${DARK} flex min-h-[80svh] items-end pt-32 pb-16 ${SIDES}`}>
        {words}
      </section>
    );

  return (
    <ScrollScene steps={openingSteps(beats.length)} labelledBy="opening-title" className={`group/film relative ${DARK}`}>
      <div className={TALL[beats.length]}>
        <div className="relative group-data-[scene=live]/film:sticky group-data-[scene=live]/film:top-0 group-data-[scene=live]/film:h-svh group-data-[scene=live]/film:overflow-clip">
          <div className="absolute inset-x-0 top-0 h-svh overflow-hidden">
            {shown ? <ScrollFilm video={shown} phone={film ? phone : null} over={[0.04, 0.96]} /> : <img src={picture!.src} {...(picture!.srcSet ? { srcSet: picture!.srcSet, sizes: "100vw" } : {})} alt="" width={picture!.width ?? undefined} height={picture!.height ?? undefined} fetchPriority="high" className="h-full w-full scale-[calc(1+var(--p,0)*0.14)] object-cover" />}
            {/* The words are read on any film: the dark comes in from the sides, and from below on a narrow screen. */}
            <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,#07080ce6,#07080c00_55%),linear-gradient(to_bottom,#07080c99,#07080c00_18%)] lg:bg-[linear-gradient(to_right,#07080cb3,#07080c00_38%,#07080c00_62%,#07080cb3),linear-gradient(to_top,#07080c99,#07080c00_45%),linear-gradient(to_bottom,#07080c80,#07080c00_16%)]" />
          </div>

          <div className={`relative flex h-svh items-end ${SIDES} pb-12 lg:pb-24 group-data-[scene=live]/film:absolute group-data-[scene=live]/film:inset-0 translate-y-[calc(var(--gone,0)*-110svh)] opacity-[calc(1-var(--leave,0))] has-focus-visible:translate-none has-focus-visible:opacity-100`}>{words}</div>

          {beats.length > 0 && (
            <ul className={`relative space-y-10 py-16 group-data-[scene=live]/film:contents`}>
              {beats.map((beat, index) => (
                <li
                  key={index}
                  className={`${TOLD_CLASS[index]} group-data-[scene=live]/film:pointer-events-none group-data-[scene=live]/film:absolute group-data-[scene=live]/film:inset-x-0 group-data-[scene=live]/film:bottom-0 group-data-[scene=live]/film:flex group-data-[scene=live]/film:lg:top-0 group-data-[scene=live]/film:lg:items-center group-data-[scene=live]/film:pb-[max(2.5rem,env(safe-area-inset-bottom))] ${SIDES} ${index % 2 === 0 ? "lg:justify-end" : ""}`}
                >
                  <div className="max-w-md space-y-3 text-pretty lg:max-w-[22rem] xl:max-w-sm">
                    {beat.title && <h2 className="font-s-heading text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">{beat.title}</h2>}
                    {beat.text && <p className="text-lg opacity-85">{beat.text}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {product && (
            <div className={`relative flex flex-wrap items-end justify-between gap-x-10 gap-y-5 py-10 ${PAD} translate-y-[calc((1-var(--here,1))*110svh)] opacity-[var(--end,1)] group-data-[scene=live]/film:absolute group-data-[scene=live]/film:inset-x-0 group-data-[scene=live]/film:bottom-0 has-focus-visible:translate-none has-focus-visible:opacity-100`}>
              <div className="space-y-1">
                <p className="font-s-heading text-3xl font-semibold tracking-tight sm:text-5xl">{product.name}</p>
                {product.price && <p className="text-xl opacity-85">{product.price}</p>}
              </div>
              <a href="#buy" className={button}>
                {buyLabel}
              </a>
            </div>
          )}

          <span aria-hidden className="absolute inset-x-0 bottom-0 hidden h-0.5 origin-left scale-x-[var(--p,0)] bg-current opacity-60 group-data-[scene=live]/film:block rtl:origin-right" />
        </div>
      </div>
    </ScrollScene>
  );
}
