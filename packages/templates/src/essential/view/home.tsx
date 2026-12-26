import { textIn } from "../../kit/localized.ts";
import type { ViewProps } from "../../kit/view-types.ts";
import type { EssentialSettings } from "../schema.ts";
import { ListLinks } from "../../kit/catalog-parts.tsx";
import { ProductGrid } from "./catalog.tsx";
import { ButtonLink, linkTarget, Paragraphs, Picture, PicturePlaceholder } from "../../kit/parts.tsx";
import { StoreVideo } from "../../kit/motion/store-video.tsx";
import { Container } from "./parts.tsx";

type Props = ViewProps<EssentialSettings>;
/** How many of the store's first products the home page shows. */
const SHOWN = 8;

/** The home page: the opening, the highlights, the story and the closing. A section with nothing to say is left out. */
export function Home(props: Props) {
  const { settings, facts, language, href, picture, video, catalog, text } = props;
  const say = (value: Parameters<typeof textIn>[0]) => textIn(value, language, facts.defaultLanguage);
  const { hero, products, highlights, story, closing } = settings.home;
  const featured = products.show ? (catalog?.featured ?? []).slice(0, SHOWN) : [];

  const heroPicture = picture(hero.picture);
  const heroVideo = video(hero.video);
  const heroText = say(hero.text) || facts.offer || "";
  const split = hero.layout === "split";
  const points = highlights.items.map((item) => ({ title: say(item.title), text: say(item.text) })).filter((item) => item.title || item.text);
  const storyText = say(story.text) || facts.offer || "";
  const storyPicture = picture(story.picture);

  return (
    <>
      <section className="bg-s-bg">
        <Container className={`grid items-center gap-10 py-14 sm:py-20 ${split ? "lg:grid-cols-2" : "text-center"}`}>
          <div className={`space-y-6 ${split ? "" : "mx-auto max-w-2xl"}`}>
            <h1 className="font-s-heading text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">{say(hero.title) || facts.name}</h1>
            {heroText && <p className="text-lg text-s-muted text-pretty">{heroText}</p>}
            {say(hero.button.label) && (
              <p>
                <a href={href(hero.button.to)} {...linkTarget(hero.button.to)} className="inline-flex min-h-12 items-center justify-center rounded-store bg-s-main px-7 py-3 font-semibold text-s-on-main transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-main">
                  {say(hero.button.label)}
                </a>
              </p>
            )}
          </div>
          <div className={`aspect-[4/3] w-full overflow-hidden rounded-store ${split ? "" : "mx-auto max-w-4xl"}`}>
            {/* The video plays where the picture is; the picture is what shows before it does, and all there is when the video is gone. */}
            {heroVideo ? (
              <StoreVideo video={heroVideo} poster={heroPicture ?? heroVideo.poster} label={text("video.label")} playLabel={text("video.play")} soundLabels={{ on: text("video.unmute"), off: text("video.mute") }} fill className="rounded-store" />
            ) : heroPicture ? (
              <Picture picture={heroPicture} eager />
            ) : (
              <PicturePlaceholder name={facts.name} />
            )}
          </div>
        </Container>
      </section>

      {featured.length > 0 && catalog && (
        <section aria-labelledby="products-title">
          <Container className="space-y-8 py-14">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="products-title" className="font-s-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                {say(products.title) || text("catalog.title")}
              </h2>
              <a href={catalog.productsHref} className="inline-flex min-h-9 items-center text-sm font-medium text-s-link underline underline-offset-4">
                {text("catalog.seeAll")}
              </a>
            </div>
            {/* The whole store and one category are the same list: nothing to choose between. */}
            {catalog.categories.length > 2 && <ListLinks label={text("catalog.categories")} links={catalog.categories} />}
            <ProductGrid items={featured} name={facts.name} text={text} />
          </Container>
        </section>
      )}

      {highlights.show && points.length > 0 && (
        <section className="border-y border-s-line bg-s-soft" aria-labelledby="highlights-title">
          <Container className="space-y-10 py-14">
            {say(highlights.title) && (
              <h2 id="highlights-title" className="font-s-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                {say(highlights.title)}
              </h2>
            )}
            <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {points.map((point, index) => (
                <li key={index} className="space-y-2 border-s-2 border-s-accent ps-5">
                  {point.title && <h3 className="font-s-heading text-lg font-semibold">{point.title}</h3>}
                  {point.text && <p className="text-s-muted">{point.text}</p>}
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}

      {story.show && storyText && (
        <section aria-labelledby="story-title">
          <Container className={`grid items-center gap-10 py-14 sm:py-20 ${storyPicture ? "lg:grid-cols-2" : ""}`}>
            {storyPicture && (
              <div className="aspect-[4/3] w-full overflow-hidden rounded-store">
                <Picture picture={storyPicture} />
              </div>
            )}
            <div className={`space-y-5 ${storyPicture ? "" : "max-w-3xl"}`}>
              {say(story.title) && (
                <h2 id="story-title" className="font-s-heading text-2xl font-semibold tracking-tight sm:text-3xl">
                  {say(story.title)}
                </h2>
              )}
              <Paragraphs text={storyText} className="text-s-muted" />
              {say(story.button.label) && (
                <p>
                  <ButtonLink href={href(story.button.to)} tone="outline">
                    {say(story.button.label)}
                  </ButtonLink>
                </p>
              )}
            </div>
          </Container>
        </section>
      )}

      {closing.show && say(closing.title) && (
        <section className="bg-s-main text-s-on-main" aria-labelledby="closing-title">
          <Container className="flex flex-col items-center gap-5 py-14 text-center">
            <h2 id="closing-title" className="font-s-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              {say(closing.title)}
            </h2>
            {say(closing.text) && <p className="max-w-xl opacity-90">{say(closing.text)}</p>}
            {say(closing.button.label) && (
              <a
                href={href(closing.button.to)}
                {...linkTarget(closing.button.to)}
                className="inline-flex min-h-12 items-center justify-center rounded-store bg-s-on-main px-7 py-3 font-semibold text-s-main transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-s-on-main"
              >
                {say(closing.button.label)}
              </a>
            )}
          </Container>
        </section>
      )}
    </>
  );
}
