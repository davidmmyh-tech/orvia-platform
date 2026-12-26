import { ContactDetails } from "../../kit/business-parts.tsx";
import type { PolicyKey } from "../../kit/pages.ts";
import { Channels, Paragraphs, Picture } from "../../kit/parts.tsx";
import { Container, Glow, HorizonArc, HorizonButton, label, NightBand, numbered, type Props, sayIn, skyOf, Stars } from "./parts.tsx";

/**
 * The About page: the night band with its title, the story set large in one reading column, a wide
 * picture running edge to edge that fades into the night above and below, and the values, numbered.
 */
export function About(props: Props) {
  const { settings, facts, picture } = props;
  const say = sayIn(props);
  const { about } = settings;
  const wide = picture(about.picture);
  const story = say(about.text) || facts.offer || "";
  const values = about.values.map((item) => ({ title: say(item.title), text: say(item.text) })).filter((item) => item.title || item.text);
  return (
    <>
      <NightBand sky={skyOf(props)} eyebrow={facts.name} title={say(about.title) || facts.name} />
      {story && (
        <Container className="py-12 sm:py-20">
          <Paragraphs text={story} className="s-reveal mx-auto max-w-3xl text-center font-s-heading text-xl leading-relaxed text-pretty text-s-ink/85 sm:text-2xl sm:leading-relaxed" />
        </Container>
      )}
      {wide && (
        <div className="relative aspect-[4/3] w-full overflow-hidden sm:aspect-[21/9]">
          <Picture picture={wide} sizes="100vw" />
          <span aria-hidden className="absolute inset-0 bg-[linear-gradient(to_bottom,var(--s-bg),transparent_22%,transparent_70%,var(--s-bg))]" />
        </div>
      )}
      {values.length > 0 && (
        <Container className="py-16 sm:py-24">
          <ol className="grid gap-x-12 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {values.map((value, index) => (
              <li key={index} className="s-reveal space-y-4 text-center">
                <p aria-hidden className="font-s-heading text-5xl leading-none font-light text-s-link tabular-nums sm:text-6xl">
                  {numbered(index)}
                </p>
                <span aria-hidden className="mx-auto block h-px w-10 bg-s-link/50" />
                {value.title && <h2 className="font-s-heading text-lg uppercase tracking-[0.14em] rtl:tracking-normal">{value.title}</h2>}
                {value.text && <p className="mx-auto max-w-xs text-pretty text-s-ink/70">{value.text}</p>}
              </li>
            ))}
          </ol>
        </Container>
      )}
    </>
  );
}

/** The Contact page: the band with its title and line, then the ways to reach the store in one quiet column. */
export function Contact(props: Props) {
  const { settings, facts, text } = props;
  const say = sayIn(props);
  const line = say(settings.contact.text);
  return (
    <>
      <NightBand sky={skyOf(props)} eyebrow={facts.name} title={say(settings.contact.title) || text("nav.contact")}>
        {line && <Paragraphs text={line} className="max-w-xl text-lg text-pretty text-s-ink/75" />}
      </NightBand>
      <Container className="py-12 sm:py-20">
        <div className="mx-auto max-w-2xl space-y-8">
          <ContactDetails
            contact={facts.contact}
            language={props.language}
            text={text}
            look={{ className: "divide-y divide-s-line border-y border-s-line", row: "grid gap-2 py-6 sm:grid-cols-[11rem_1fr] sm:gap-8", label: `text-s-ink/55 ${label}`, value: "text-lg text-s-ink/85", link: "text-s-link transition-colors hover:text-s-ink" }}
          />
          <Channels facts={facts} text={text} />
          {props.contact}
        </div>
      </Container>
    </>
  );
}

/** A policy: its name in the band, then the text in a narrow column made for reading. */
export function Policy(props: Props & { policy: PolicyKey }) {
  const { policy, settings, facts, text } = props;
  const written = sayIn(props)(settings.site.policies[policy]);
  return (
    <>
      <NightBand sky={skyOf(props)} eyebrow={facts.name} title={text(`policy.${policy}`)} />
      <Container className="py-12 sm:py-20">
        <div className="mx-auto max-w-2xl">{written ? <Paragraphs text={written} className="text-[1.0625rem] leading-8 text-s-ink/85" /> : <p className="text-center text-s-ink/70">{text("policy.empty")}</p>}</div>
      </Container>
    </>
  );
}

/** The store's own page for an address it has no page at: the night, an empty horizon, and the way home. */
export function NotFound(props: Props) {
  const { settings, href, text } = props;
  const say = sayIn(props);
  return (
    <section className="relative isolate overflow-hidden">
      <Stars className="-z-10 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <Glow className="-z-10" />
      <Container className="flex min-h-[70svh] flex-col items-center justify-center gap-6 pt-20 pb-32 text-center">
        <p aria-hidden className="font-s-heading text-7xl leading-none font-light tracking-[0.2em] text-s-link/80 sm:text-9xl">
          404
        </p>
        <h1 className={`font-s-heading text-2xl uppercase tracking-[0.12em] text-balance rtl:tracking-normal sm:text-4xl`}>{say(settings.notFound.title) || text("notFound.title")}</h1>
        <p className="max-w-md text-pretty text-s-ink/70">{say(settings.notFound.text) || text("notFound.text")}</p>
        <p className="pt-3">
          <HorizonButton href={href("home")}>{text("notFound.back")}</HorizonButton>
        </p>
      </Container>
      <HorizonArc />
    </section>
  );
}
