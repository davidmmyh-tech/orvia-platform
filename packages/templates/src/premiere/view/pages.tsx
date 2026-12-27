import { channelsBeside, hasContact } from "../../kit/business.ts";
import { ContactDetails } from "../../kit/business-parts.tsx";
import { textIn } from "../../kit/localized.ts";
import { POLICY_KEYS, type PolicyKey } from "../../kit/pages.ts";
import { Paragraphs, Picture } from "../../kit/parts.tsx";
import { RichTextView } from "../../kit/rich-text-view.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import type { PremiereSettings } from "../schema.ts";
import { Opening } from "./opening.tsx";
import { Beam, button, Container, Credits, credits, pageTitle, quietLink, sectionTitle, TitleCard, underBar } from "./parts.tsx";
import { BuyPanel, Gallery } from "./product.tsx";

type Props = ViewProps<PremiereSettings>;
/** A setting's text in the page's language. */
const sayIn =
  ({ language, facts }: Props) =>
  (value: Parameters<typeof textIn>[0]) =>
    textIn(value, language, facts.defaultLanguage);

/**
 * The home page opens on the product's film, played by the scroll, then buys it: its pictures
 * beside its price and choices, a few details set as end credits, how it is made, and the
 * questions a buyer asks. A store with no product yet shows its name and the way to reach it.
 */
export function Home(props: Props) {
  const { settings, facts, picture, video, catalog, text, href } = props;
  const say = sayIn(props);
  const { hero, film, highlights, story, buy, questions } = settings.home;
  const product = catalog?.product ?? null;
  const beats = film.beats.map((beat) => ({ title: say(beat.title), text: say(beat.text) })).filter((beat) => beat.title || beat.text);
  const details = highlights.show ? highlights.items.filter((item) => say(item.title) || say(item.text)) : [];
  const storyText = say(story.text);
  const storyPicture = picture(story.picture);
  const asked = questions.show ? questions.items.filter((item) => say(item.question) && say(item.answer)) : [];
  return (
    <>
      <Opening
        title={say(hero.title) || product?.title || facts.name}
        line={say(hero.text) || facts.offer || ""}
        beats={beats}
        film={video(film.video)}
        phone={video(film.phone)}
        picture={picture(hero.picture) ?? product?.pictures[0]?.picture ?? null}
        product={product ? { name: product.title, price: product.price } : null}
        buyLabel={text("page.buy")}
        contact={{ href: href("contact"), label: text("nav.contact") }}
      />

      {product && (
        <section id="buy" aria-labelledby="buy-title" className="relative isolate scroll-mt-4 overflow-clip">
          <Beam />
          <Container className="space-y-12 py-24 sm:py-36">
            <h2 id="buy-title" className={sectionTitle}>
              {say(buy.title)}
            </h2>
            <div className="grid items-start gap-12 lg:grid-cols-[7fr_5fr] lg:gap-20">
              <Gallery product={product} name={facts.name} text={text} />
              <div className="lg:sticky lg:top-24">
                <BuyPanel product={product} text={text} heading="h3" />
              </div>
            </div>
          </Container>
        </section>
      )}

      {details.length > 0 && (
        <section aria-labelledby="details-title">
          <Container className="space-y-14 py-24 sm:space-y-20 sm:py-36">
            <h2 id="details-title" className={`${sectionTitle} s-reveal text-center`}>
              {say(highlights.title)}
            </h2>
            {/* End credits: the fact on one side of the page's centre line, what there is to say of it on the other. */}
            <ul className="space-y-12 sm:space-y-16">
              {details.map((item, index) => (
                <li key={index} className="s-reveal grid gap-x-12 gap-y-2 text-center sm:grid-cols-2 sm:items-baseline sm:text-start">
                  <h3 className="font-s-heading text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-end sm:text-5xl">{say(item.title)}</h3>
                  {say(item.text) && <p className="mx-auto max-w-sm text-lg text-pretty text-s-muted sm:mx-0">{say(item.text)}</p>}
                </li>
              ))}
            </ul>
          </Container>
        </section>
      )}

      {story.show && (storyText || storyPicture) && (
        <section aria-labelledby="story-title" className={storyPicture ? "grid items-center lg:grid-cols-2" : ""}>
          {storyPicture && (
            // It fades into the page on the text's side, and above and below: no edge to see.
            <div className="aspect-square [mask-image:linear-gradient(to_bottom,transparent,black_14%,black_80%,transparent)] lg:[mask-composite:intersect] lg:[mask-image:linear-gradient(to_right,black_60%,transparent),linear-gradient(to_bottom,transparent,black_14%,black_86%,transparent)] lg:rtl:[mask-image:linear-gradient(to_left,black_60%,transparent),linear-gradient(to_bottom,transparent,black_14%,black_86%,transparent)]">
              <Picture picture={storyPicture} className="!rounded-none" />
            </div>
          )}
          <div className={`s-reveal space-y-7 px-5 py-10 sm:px-10 lg:py-24 ${storyPicture ? "max-w-xl" : "mx-auto max-w-3xl"}`}>
            <h2 id="story-title" className={sectionTitle}>
              {say(story.title)}
            </h2>
            {storyText && <Paragraphs text={storyText} className="text-lg text-pretty text-s-muted sm:text-xl" />}
          </div>
        </section>
      )}

      {asked.length > 0 && (
        <section aria-labelledby="questions-title">
          <Container className="grid gap-10 py-24 sm:py-36 lg:grid-cols-[2fr_3fr] lg:gap-20">
            <h2 id="questions-title" className={`${sectionTitle} lg:sticky lg:top-24 lg:self-start`}>
              {say(questions.title)}
            </h2>
            <div className="divide-y divide-s-line border-y border-s-line">
              {asked.map((item, index) => (
                // Open and closed by the browser itself: no script.
                <details key={index} className="group">
                  <summary className="flex min-h-20 cursor-pointer list-none items-center justify-between gap-6 py-4 font-s-heading text-xl font-medium text-s-muted transition group-open:text-s-ink hover:text-s-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current sm:text-2xl [&::-webkit-details-marker]:hidden">
                    {say(item.question)}
                    <span aria-hidden className="text-3xl font-light transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <Paragraphs text={say(item.answer)} className="max-w-prose pb-8 text-lg text-s-muted" />
                </details>
              ))}
            </div>
          </Container>
        </section>
      )}
    </>
  );
}

/** The product's own page: where a choice of variant leads. The same buying as the home page, with its formatted sections under it. */
export function ProductPage(props: Props) {
  const { catalog, facts, text, picture, address } = props;
  const product = catalog?.product;
  if (!product) return null;
  return (
    <div className={`${underBar} relative isolate overflow-clip`}>
      <Beam />
      <Container className="space-y-24 pt-24 pb-24 sm:pt-28 sm:pb-36">
        <div className="grid items-start gap-12 lg:grid-cols-[7fr_5fr] lg:gap-20">
          <Gallery product={product} name={facts.name} text={text} eager />
          <div className="lg:sticky lg:top-24">
            <BuyPanel product={product} text={text} heading="h1" />
          </div>
        </div>
        {product.sections.map((section, index) => (
          <section key={index} className={section.title ? "grid gap-6 border-t border-s-line pt-10 lg:grid-cols-[2fr_3fr] lg:gap-20" : "mx-auto max-w-3xl"}>
            {section.title && <h2 className="font-s-heading text-3xl font-semibold tracking-tight text-balance">{section.title}</h2>}
            <div className="max-w-prose space-y-4">
              <RichTextView content={section.content} picture={picture} address={address} />
            </div>
          </section>
        ))}
      </Container>
    </div>
  );
}

export function About(props: Props) {
  const { settings, facts, picture, href, text } = props;
  const say = sayIn(props);
  const story = say(settings.about.text) || facts.offer || "";
  return (
    <>
      <TitleCard title={say(settings.about.title) || facts.name} still={picture(settings.about.picture)} tall />
      <Container className="space-y-12 pt-6 pb-24 sm:pb-36">
        {story && <Paragraphs text={story} className="max-w-4xl font-s-heading text-2xl leading-snug font-medium text-pretty sm:text-4xl sm:leading-snug" />}
        <p>
          <a href={href("home")} className={button}>
            {text("page.buy")}
          </a>
        </p>
      </Container>
    </>
  );
}

/** A channel's key as its name: "instagram" is Instagram. */
const channelName = (channel: string) => {
  const words = channel.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export function Contact(props: Props) {
  const { settings, facts, text, language, picture } = props;
  const say = sayIn(props);
  const line = say(settings.contact.text);
  // The brief lists the email too: it is said once.
  const channels = channelsBeside(facts).filter((item) => item.handle !== facts.contact?.email);
  const link = "underline-offset-8 hover:underline focus-visible:underline";
  return (
    <>
      <TitleCard title={say(settings.contact.title) || text("nav.contact")} line={line ? <Paragraphs text={line} /> : null} still={picture(settings.home.hero.picture)} />
      <Container className="space-y-16 pt-8 pb-24 sm:space-y-24 sm:pb-36">
        <div className="space-y-4 text-lg sm:text-xl">
          <ContactDetails contact={facts.contact} language={language} text={text} look={{ className: credits.list, row: credits.row, label: credits.label, value: credits.value, link }} />
          {channels.length > 0 && (
            <Credits
              items={channels.map((item) => ({
                name: channelName(item.channel),
                value: /^https:\/\/\S+$/i.test(item.handle) ? (
                  <a href={item.handle} target="_blank" rel="noopener noreferrer" className={link}>
                    <bdi dir="ltr">{item.handle.replace(/^https:\/\/(www\.)?/i, "")}</bdi>
                  </a>
                ) : (
                  <bdi dir="ltr">{item.handle}</bdi>
                ),
              }))}
            />
          )}
          {channels.length === 0 && !hasContact(facts.contact) && <p className="text-center text-s-muted">{text("contact.empty")}</p>}
        </div>
        {props.contact && <div className="mx-auto max-w-3xl">{props.contact}</div>}
      </Container>
    </>
  );
}

/** A policy, with the store's others beside it to go between. */
export function Policy(props: Props & { policy: PolicyKey }) {
  const { policy, settings, text, href } = props;
  const written = sayIn(props)(settings.site.policies[policy]);
  return (
    <>
      <TitleCard title={text(`policy.${policy}`)} still={null} />
      <Container className="pb-24 sm:pb-36">
        <div className="grid gap-12 border-t border-s-line pt-10 lg:grid-cols-[3fr_2fr] lg:gap-20">
          {written ? <Paragraphs text={written} className="max-w-prose text-lg sm:text-xl" /> : <p className="text-lg text-s-muted">{text("policy.empty")}</p>}
          <nav aria-label={text("policies.label")} className="lg:text-end">
            <ul>
              {POLICY_KEYS.map((key) => (
                <li key={key}>
                  <a href={href(key)} aria-current={key === policy ? "page" : undefined} className={`${quietLink} aria-[current=page]:text-s-ink`}>
                    {text(`policy.${key}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </Container>
    </>
  );
}

/** The page for an address the store has no page at, with the way back to the product. */
export function NotFound(props: Props) {
  const { settings, href, text } = props;
  const say = sayIn(props);
  return (
    <div className="relative isolate -mt-14 flex min-h-[70svh] flex-col items-center justify-center gap-6 overflow-hidden px-5 py-28 text-center">
      <Beam />
      <h1 className={pageTitle}>{say(settings.notFound.title) || text("notFound.title")}</h1>
      <p className="max-w-md text-lg text-s-muted">{say(settings.notFound.text) || text("notFound.text")}</p>
      <a href={href("home")} className={button}>
        {text("notFound.back")}
      </a>
    </div>
  );
}
