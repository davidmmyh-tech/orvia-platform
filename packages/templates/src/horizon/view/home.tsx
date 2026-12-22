import { Price } from "../../kit/catalog-parts.tsx";
import { ScrollScene } from "../../kit/motion/scroll-scene.tsx";
import { linkTarget } from "../../kit/parts.tsx";
import type { ShownPicture } from "../../kit/view-types.ts";
import { Brackets, Container, display, Eyebrow, Glow, HorizonButton, label, numbered, type Props, sayIn, sectionTitle, NightPlaceholder, Stars } from "./parts.tsx";

/** How many of the store's first products the home page's reel shows. */
const SHOWN = 6;

/**
 * Steps of the opening scene, as windows of its progress (0–1). The haze lifts first and the
 * title's letters close in while the far layer settles; the near layer's ground comes up into
 * place, then the middle layer climbs from behind it, over the horizon; last, everything lifts away
 * and the near layer's ground fills the screen, which is where the page goes on.
 */
const OPENING = {
  clear: [0, 0.16],
  title: [0.02, 0.3],
  settle: [0, 0.6],
  front: [0, 0.3],
  rise: [0.2, 0.64],
  leave: [0.74, 1],
} as const;

/** The collection's reel travels over this window of its scene. */
const REEL = [0.06, 0.94] as const;

/**
 * Horizon's home page: the opening scene, the chapters, the collection, the route and the closing.
 * A section with nothing to say is left out, and each moving part has a still version, drawn by
 * the server, which is what a page with no script shows.
 */
export function Home(props: Props) {
  return (
    <>
      <Opening {...props} />
      <Collection {...props} />
      <Route {...props} />
      <Closing {...props} />
    </>
  );
}

/** One picture of the opening scene, laid over the whole stage with the crop every layer shares, so the layers stay lined up at every width. */
function Layer({ picture, className, eager = false, apron = false }: { picture: ShownPicture; className: string; eager?: boolean; apron?: boolean }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 will-change-transform ${className}`}>
      <img
        src={picture.src}
        {...(picture.srcSet ? { srcSet: picture.srcSet, sizes: "100vw" } : {})}
        alt=""
        width={picture.width ?? undefined}
        height={picture.height ?? undefined}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        className="h-full w-full object-cover object-[50%_100%]"
      />
      {/* The near layer's ground goes on below it, so when it climbs it fills the screen and hands over to the page with no seam. */}
      {apron && <div className="absolute inset-x-0 top-full h-[120vh] bg-s-bg" />}
    </div>
  );
}

function Opening(props: Props) {
  const { settings, facts, picture, catalog, href, text } = props;
  const say = sayIn(props);
  const { hero } = settings.home;
  const back = picture(hero.picture);
  const rise = picture(hero.rise);
  const front = picture(hero.front);
  const line = say(hero.text) || facts.offer || "";
  const mark = say(hero.mark);
  const sells = Boolean(catalog?.open && catalog.featured.length > 0);
  const layered = Boolean(rise || front);
  // A scene needs a picture to move; with the motion off, or none, the opening is still.
  const moves = hero.move && Boolean(back || layered);

  const stage = (
    <div
      className={`relative overflow-hidden bg-s-bg ${moves ? "h-[88svh] min-h-[34rem] group-data-[scene=live]/opening:sticky group-data-[scene=live]/opening:top-0 group-data-[scene=live]/opening:h-svh" : "h-[88svh] min-h-[34rem]"}`}
    >
      {/* With no picture, the night itself: a few stars and the glow of a horizon. */}
      {!back && <Stars />}
      {!back && <Glow />}
      {back && <Layer picture={back} eager className="[transform:translate3d(0,calc(var(--leave,0)*-6vh),0)_scale(calc(1.14_-_0.14*var(--settle,1)))]" />}
      {/* Starts on the near layer's horizon, its top just showing, and climbs out from behind it. */}
      {rise && <Layer picture={rise} className="[transform:translate3d(0,calc((1_-_var(--rise,1))*34vh_-_var(--leave,0)*14vh),0)_scale(calc(0.9_+_0.1*var(--rise,1)))]" />}
      {/* A haze over the scene that lifts as the page starts to scroll. Gone with no script. */}
      {moves && <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_42%,color-mix(in_srgb,var(--s-bg)_35%,transparent),color-mix(in_srgb,var(--s-bg)_94%,transparent))] opacity-[calc(1_-_var(--clear,1))]" />}

      {/* The title sits between the far layers and the near one, alone high in the sky. */}
      <div className="absolute inset-x-0 top-[13%] px-5 text-center [transform:translate3d(0,calc(var(--p,0)*-7vh),0)] sm:top-[15%]">
        <h1 id="opening-title" className={`${display} mx-auto max-w-[18ch] text-[clamp(2.5rem,9vw,8rem)] leading-none [text-shadow:0_4px_40px_rgb(0_0_0/0.45)] ltr:tracking-[calc(0.16em_+_0.34em*(1_-_var(--title,1)))]`}>
          {say(hero.title) || facts.name}
        </h1>
      </div>

      {front && <Layer picture={front} apron className="[transform:translate3d(0,calc((1_-_var(--front,1))*12vh_-_var(--leave,0)*86vh),0)]" />}

      {/* The line and the way on stand on the ground in front, which carries them away. */}
      <div className="absolute inset-x-0 bottom-[13%] px-5 text-center [transform:translate3d(0,calc(var(--leave,0)*-86vh),0)] sm:bottom-[15%]">
        {line && <p className="mx-auto max-w-xl text-base text-pretty text-s-ink/85 [text-shadow:0_2px_16px_rgb(0_0_0/0.6)] sm:text-lg">{line}</p>}
        <p className="mt-6">{sells && catalog ? <HorizonButton href={catalog.productsHref}>{text("catalog.seeAll")}</HorizonButton> : <HorizonButton href={href("contact")}>{text("nav.contact")}</HorizonButton>}</p>
      </div>

      {/* A viewfinder's corners, the corner line and the way down. */}
      <div aria-hidden className="pointer-events-none absolute inset-4 text-s-ink/40 opacity-[calc(1_-_var(--leave,0))] sm:inset-6">
        <Brackets className="inset-0" />
      </div>
      {mark && <p className={`pointer-events-none absolute start-7 bottom-7 text-s-ink/75 opacity-[calc(1_-_var(--leave,0))] sm:start-10 sm:bottom-10 ${label}`}>{mark}</p>}
      <span aria-hidden className="pointer-events-none absolute end-7 bottom-7 text-s-ink/70 opacity-[calc(1_-_var(--leave,0))] motion-safe:animate-bounce sm:end-10 sm:bottom-10">
        ↓
      </span>
    </div>
  );

  if (!moves) return <section aria-labelledby="opening-title">{stage}</section>;
  return (
    <ScrollScene steps={OPENING} labelledBy="opening-title" className={`group/opening relative ${layered ? "data-[scene=live]:h-[360svh]" : "data-[scene=live]:h-[220svh]"}`}>
      {stage}
    </ScrollScene>
  );
}

/**
 * The first of the store's products, passing sideways as the page scrolls, the one in the middle in
 * focus: each a tall picture with its name and price, leading to its page, beside the section's
 * title and the way to all of them. Fewer than three, or with motion off, they stand in a row that
 * slides under a finger.
 */
function Collection(props: Props) {
  const { settings, catalog, text } = props;
  const say = sayIn(props);
  const { products } = settings.home;
  const shown = products.show ? (catalog?.featured ?? []).slice(0, SHOWN) : [];
  if (!catalog || shown.length === 0) return null;
  const reel = shown.length >= 3;

  const items = (
    <ol data-reel className={`flex gap-5 px-5 will-change-transform sm:gap-7 sm:px-8 [transform:translate3d(var(--reel-x,0px),0,0)] ${reel ? "w-max lg:ps-0" : "lg:px-0"}`}>
      {shown.map((card, index) => (
        <li key={card.href} data-reel-item className={`shrink-0 origin-bottom opacity-[calc(1_-_var(--dim,0)*0.6)] [transform:scale(calc(1_-_var(--dim,0)*0.07))] ${reel ? "w-[72vw] sm:w-[44vw] lg:w-[clamp(16rem,24vw,22rem)]" : "w-[72vw] max-w-sm sm:w-full sm:flex-1"}`}>
          <a href={card.href} className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-link">
            <div className="relative aspect-[3/4] overflow-hidden rounded-store bg-[radial-gradient(ellipse_at_50%_70%,color-mix(in_srgb,var(--s-link)_14%,transparent),transparent_70%)] bg-s-soft">
              {card.picture ? <img src={card.picture.src} {...(card.picture.srcSet ? { srcSet: card.picture.srcSet, sizes: "(min-width: 1024px) 34vw, 100vw" } : {})} alt="" width={card.picture.width ?? undefined} height={card.picture.height ?? undefined} loading="lazy" decoding="async" className="h-full w-full object-cover transition-[scale] duration-700 [transform:translate3d(calc(var(--off,0)*-48px),0,0)_scale(1.12)] group-hover:scale-[1.04]" /> : <NightPlaceholder name={card.title} />}
              {!card.available && <span className={`absolute inset-x-0 bottom-0 bg-s-bg/80 py-2 text-center text-[0.625rem] text-s-ink backdrop-blur ${label}`}>{text("product.outOfStock")}</span>}
            </div>
            <div className="mt-4 flex gap-4">
              <span aria-hidden className={`${label} pt-0.5 text-s-link`}>
                {numbered(index)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-s-heading text-base uppercase tracking-[0.1em] rtl:tracking-normal">{card.title}</span>
                <span className="mt-1.5 flex items-baseline justify-between gap-3">
                  <span className="text-s-link">
                    <Price price={card.price} compareAt={card.compareAt} from={card.from} text={text} />
                  </span>
                  <span aria-hidden className="text-s-link transition-transform duration-300 group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1">
                    →
                  </span>
                </span>
              </span>
            </div>
          </a>
        </li>
      ))}
    </ol>
  );
  const heading = (
    <div className="relative z-10 flex shrink-0 flex-col justify-center gap-5 px-5 sm:px-8 lg:w-[34vw] lg:self-stretch lg:bg-[linear-gradient(to_right,var(--s-bg)_82%,transparent)] lg:ps-[6vw] lg:pe-12 lg:rtl:bg-[linear-gradient(to_left,var(--s-bg)_82%,transparent)]">
      <h2 id="collection-title" className={sectionTitle}>
        {say(products.title) || text("catalog.title")}
      </h2>
      {/* How far through the products the page is, once they move. */}
      {reel && (
        <span aria-hidden className="hidden h-px w-32 bg-s-line group-data-[scene=live]/reel:block">
          <span className="block h-full origin-left scale-x-[var(--reel,0)] bg-s-link rtl:origin-right" />
        </span>
      )}
      <a href={catalog.productsHref} className={`inline-flex min-h-11 w-fit items-center text-s-link underline-offset-8 hover:underline ${label}`}>
        {text("catalog.seeAll")}
      </a>
    </div>
  );

  if (!reel || !settings.home.hero.move)
    return (
      <section id="collection" aria-labelledby="collection-title" className="scroll-mt-24 space-y-10 py-20 sm:py-28">
        {heading}
        <div className="overflow-x-auto [scrollbar-width:none] lg:mx-auto lg:max-w-7xl lg:px-12">{items}</div>
      </section>
    );
  return (
    <ScrollScene reel={REEL} id="collection" labelledBy="collection-title" className="group/reel relative scroll-mt-24 data-[scene=live]:h-[300svh]">
      <div className="flex flex-col justify-center gap-10 py-20 sm:py-28 group-data-[scene=live]/reel:sticky group-data-[scene=live]/reel:top-0 group-data-[scene=live]/reel:h-svh group-data-[scene=live]/reel:overflow-hidden group-data-[scene=live]/reel:py-0 lg:flex-row lg:items-center lg:gap-0">
        {heading}
        <div className="min-w-0 overflow-x-auto [scrollbar-width:none] group-data-[scene=live]/reel:overflow-visible lg:flex-1">{items}</div>
      </div>
    </ScrollScene>
  );
}

/** The route from where the product begins to the buyer: numbered steps on a line drawn as the page passes it (CSS alone), beside one large number. */
function Route(props: Props) {
  const { settings } = props;
  const say = sayIn(props);
  const { route } = settings.home;
  if (!route.show) return null;
  const steps = route.steps.map((step) => ({ title: say(step.title), text: say(step.text) })).filter((step) => step.title);
  if (steps.length === 0) return null;
  const figure = say(route.figure.value);
  return (
    <section aria-labelledby="route-title" className="border-t border-s-line">
      <Container className="grid gap-14 py-20 sm:py-28 lg:grid-cols-[2fr_3fr] lg:gap-24">
        <div className="space-y-10 lg:sticky lg:top-32 lg:self-start">
          <h2 id="route-title" className={sectionTitle}>
            {say(route.title)}
          </h2>
          {figure && (
            <p className="space-y-3">
              <span className="block font-s-heading text-[clamp(3.25rem,8vw,6.5rem)] leading-none text-s-link tabular-nums">{figure}</span>
              {say(route.figure.label) && <span className={`block text-s-ink/60 ${label}`}>{say(route.figure.label)}</span>}
            </p>
          )}
        </div>
        <ol className="relative space-y-14 ps-12">
          <span aria-hidden className="absolute start-[7px] top-2 bottom-2 w-px bg-s-line" />
          <span aria-hidden className="s-draw absolute start-[7px] top-2 bottom-2 w-px bg-s-link" />
          {steps.map((step, index) => (
            <li key={index} className="s-reveal relative space-y-2">
              <span aria-hidden className="absolute -start-12 top-1 size-[15px] rounded-full border border-s-link bg-s-bg" />
              <p aria-hidden className={`${label} text-s-link`}>
                {numbered(index)}
              </p>
              <h3 className="font-s-heading text-lg uppercase tracking-[0.1em] rtl:tracking-normal sm:text-xl">{step.title}</h3>
              {step.text && <p className="max-w-prose text-pretty text-s-ink/70">{step.text}</p>}
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

/** The last invitation, over the glow of a horizon: the opening, bookended. */
function Closing(props: Props) {
  const { settings, href } = props;
  const say = sayIn(props);
  const { closing } = settings.home;
  if (!closing.show || !say(closing.title)) return null;
  return (
    <section aria-labelledby="closing-title" className="relative overflow-hidden border-t border-s-line">
      <Glow />
      <Container className="relative flex flex-col items-center gap-6 py-28 text-center sm:py-40">
        <Eyebrow>{props.facts.name}</Eyebrow>
        <h2 id="closing-title" className={`${display} max-w-[20ch] text-3xl leading-tight sm:text-5xl`}>
          {say(closing.title)}
        </h2>
        {say(closing.text) && <p className="max-w-xl text-lg text-pretty text-s-ink/75">{say(closing.text)}</p>}
        {say(closing.button.label) && (
          <p className="pt-4">
            <HorizonButton href={href(closing.button.to)} external={linkTarget(closing.button.to)}>
              {say(closing.button.label)}
            </HorizonButton>
          </p>
        )}
      </Container>
    </section>
  );
}
