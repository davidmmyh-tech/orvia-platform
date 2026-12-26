import { ContactDetails } from "../../kit/business-parts.tsx";
import { textIn } from "../../kit/localized.ts";
import type { PolicyKey } from "../../kit/pages.ts";
import { ButtonLink, Channels, Paragraphs, Picture } from "../../kit/parts.tsx";
import { RichTextView } from "../../kit/rich-text-view.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import type { ShowcaseSettings } from "../schema.ts";
import { Container } from "./chrome.tsx";
import { BuyPanel, Gallery, Stage } from "./product.tsx";

type Props = ViewProps<ShowcaseSettings>;
const titleClass = "font-s-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl";
const sectionTitle = "font-s-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl";
/** A setting's text in the page's language. */
const sayIn =
  ({ language, facts }: Props) =>
  (value: Parameters<typeof textIn>[0]) =>
    textIn(value, language, facts.defaultLanguage);

/**
 * The home page is the product: on its stage (its 3D model, turned by the shopper), a few details,
 * how it is made, what buys it, and the questions a buyer asks. A store with no product yet shows
 * the stage and the way to reach it.
 */
export function Home(props: Props) {
  const { settings, facts, picture, model, catalog, text, href } = props;
  const say = sayIn(props);
  const { hero, highlights, story, buy, questions } = settings.home;
  const product = catalog?.product ?? null;
  const name = product?.title || facts.name;
  const line = say(hero.text) || facts.offer || "";
  const poster = picture(hero.picture) ?? product?.pictures[0]?.picture ?? null;
  const details = highlights.show ? highlights.items.filter((item) => say(item.title) || say(item.text)) : [];
  const storyText = say(story.text);
  const storyPicture = picture(story.picture);
  const asked = questions.show ? questions.items.filter((item) => say(item.question) && say(item.answer)) : [];
  return (
    <>
      <section className="overflow-hidden">
        <Container className="grid items-center gap-10 py-10 sm:py-14 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[5fr_6fr] lg:gap-16">
          <div className="space-y-6">
            <h1 className="font-s-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">{say(hero.title) || name}</h1>
            {line && <p className="max-w-prose text-lg text-pretty text-s-muted">{line}</p>}
            {product ? (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <ButtonLink href="#buy">{text("page.buy")}</ButtonLink>
                {product.price && <span className="text-lg font-semibold">{product.price}</span>}
              </div>
            ) : (
              <ButtonLink href={href("contact")}>{text("nav.contact")}</ButtonLink>
            )}
          </div>
          <Stage model={model(hero.model)} poster={poster} alt={name} hint={text("model.hint")} sampleNote={text("model.sample")} turn={hero.turn} name={name} eager />
        </Container>
      </section>

      {details.length > 0 && (
        <section aria-labelledby="details-title" className="border-t border-s-line">
          <Container className="space-y-10 py-16 sm:py-20">
            <h2 id="details-title" className={`${sectionTitle} s-reveal`}>
              {say(highlights.title)}
            </h2>
            <ol className={`grid gap-x-10 gap-y-10 sm:grid-cols-2 ${details.length === 4 ? "lg:grid-cols-4" : details.length > 2 ? "lg:grid-cols-3" : ""}`}>
              {details.map((item, index) => (
                <li key={index} className="s-reveal space-y-2 border-t border-s-ink pt-4">
                  <p aria-hidden className="text-sm text-s-muted tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="text-lg font-semibold">{say(item.title)}</h3>
                  {say(item.text) && <p className="text-s-muted text-pretty">{say(item.text)}</p>}
                </li>
              ))}
            </ol>
          </Container>
        </section>
      )}

      {story.show && (storyText || storyPicture) && (
        <section aria-labelledby="story-title" className="bg-s-soft">
          <Container className={`grid items-center gap-10 py-16 sm:py-20 ${storyPicture ? "lg:grid-cols-2 lg:gap-16" : ""}`}>
            {storyPicture && (
              <div className="s-reveal aspect-square overflow-hidden rounded-store">
                <Picture picture={storyPicture} />
              </div>
            )}
            <div className="s-reveal max-w-prose space-y-5">
              <h2 id="story-title" className={sectionTitle}>
                {say(story.title)}
              </h2>
              {storyText && <Paragraphs text={storyText} className="text-lg text-s-muted" />}
            </div>
          </Container>
        </section>
      )}

      {product && (
        <section id="buy" aria-labelledby="buy-title" className="scroll-mt-20">
          <Container className="space-y-10 py-16 sm:py-20">
            <h2 id="buy-title" className={`${sectionTitle} text-center`}>
              {say(buy.title)}
            </h2>
            <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
              <Gallery product={product} name={facts.name} text={text} />
              <div className="lg:sticky lg:top-24">
                <BuyPanel product={product} text={text} heading="h2" />
              </div>
            </div>
          </Container>
        </section>
      )}

      {asked.length > 0 && (
        <section aria-labelledby="questions-title" className="border-t border-s-line">
          <Container className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[1fr_2fr]">
            <h2 id="questions-title" className={sectionTitle}>
              {say(questions.title)}
            </h2>
            <div className="divide-y divide-s-line border-y border-s-line">
              {asked.map((item, index) => (
                // Open and closed by the browser itself: no script.
                <details key={index} className="group py-1">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                    {say(item.question)}
                    <span aria-hidden className="text-xl text-s-muted transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <Paragraphs text={say(item.answer)} className="pb-5 text-s-muted" />
                </details>
              ))}
            </div>
          </Container>
        </section>
      )}
    </>
  );
}

/** The product's own page: where a choice of variant leads. The same buying as the home page, with its model first where it has one, and its formatted sections under it. */
export function ProductPage(props: Props) {
  const { settings, catalog, facts, text, picture, model, address } = props;
  const product = catalog?.product;
  if (!product) return null;
  const shown = model(settings.home.hero.model);
  const poster = picture(settings.home.hero.picture) ?? product.pictures[0]?.picture ?? null;
  return (
    <Container className="space-y-16 py-8 sm:py-12">
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="space-y-3">
          {shown && <Stage model={shown} poster={poster} alt={product.title} hint={text("model.hint")} sampleNote={text("model.sample")} turn={false} name={product.title} />}
          <Gallery product={product} name={facts.name} text={text} eager={!shown} />
        </div>
        <div className="lg:sticky lg:top-24">
          <BuyPanel product={product} text={text} heading="h1" />
        </div>
      </div>
      {product.sections.map((section, index) => (
        <section key={index} className="mx-auto max-w-3xl space-y-4 border-t border-s-line pt-8">
          {section.title && <h2 className="font-s-heading text-xl font-semibold">{section.title}</h2>}
          <RichTextView content={section.content} picture={picture} address={address} />
        </section>
      ))}
    </Container>
  );
}

export function About(props: Props) {
  const { settings, facts, picture } = props;
  const say = sayIn(props);
  const wide = picture(settings.about.picture);
  const story = say(settings.about.text) || facts.offer || "";
  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className={titleClass}>{say(settings.about.title) || facts.name}</h1>
        {story && <Paragraphs text={story} className="text-lg text-s-muted" />}
      </div>
      {wide && (
        <div className="aspect-video overflow-hidden rounded-store">
          <Picture picture={wide} eager sizes="100vw" />
        </div>
      )}
    </Container>
  );
}

export function Contact(props: Props) {
  const { settings, facts, text } = props;
  const say = sayIn(props);
  return (
    <Container className="py-10 sm:py-14">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className={titleClass}>{say(settings.contact.title) || text("nav.contact")}</h1>
        {say(settings.contact.text) && <Paragraphs text={say(settings.contact.text)} className="text-s-muted" />}
        <ContactDetails contact={facts.contact} language={props.language} text={text} look={{ className: "divide-y divide-s-line border-y border-s-line text-sm", row: "grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6", label: "font-medium text-s-ink" }} />
        <Channels facts={facts} text={text} />
        {props.contact}
      </div>
    </Container>
  );
}

export function Policy(props: Props & { policy: PolicyKey }) {
  const { policy, settings, text } = props;
  const written = sayIn(props)(settings.site.policies[policy]);
  return (
    <Container className="py-10 sm:py-14">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className={titleClass}>{text(`policy.${policy}`)}</h1>
        {written ? <Paragraphs text={written} /> : <p className="border-y border-s-line py-5 text-s-muted">{text("policy.empty")}</p>}
      </div>
    </Container>
  );
}

/** The page for an address the store has no page at, with the way back to the product. */
export function NotFound(props: Props) {
  const { settings, href, text } = props;
  const say = sayIn(props);
  return (
    <Container className="flex flex-col items-center gap-5 py-24 text-center">
      <h1 className={titleClass}>{say(settings.notFound.title) || text("notFound.title")}</h1>
      <p className="text-lg text-s-muted">{say(settings.notFound.text) || text("notFound.text")}</p>
      <ButtonLink href={href("home")}>{text("notFound.back")}</ButtonLink>
    </Container>
  );
}
