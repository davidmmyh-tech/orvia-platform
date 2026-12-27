import { ContactDetails } from "../../kit/business-parts.tsx";
import { textIn } from "../../kit/localized.ts";
import { POLICY_KEYS, type PolicyKey } from "../../kit/pages.ts";
import { Channels, Paragraphs, Picture } from "../../kit/parts.tsx";
import { arch, button, Container, counter, floor, pageTitle, type Props } from "./parts.tsx";

const sayIn =
  ({ language, facts }: Pick<Props, "language" | "facts">) =>
  (value: Parameters<typeof textIn>[0]) =>
    textIn(value, language, facts.defaultLanguage);

/** The way in: the title on the main colour with the picture in its arch beside it, then what the business stands for as counters. */
export function About(props: Props) {
  const { settings, facts, picture } = props;
  const say = sayIn(props);
  const { about } = settings;
  const shown = picture(about.picture);
  const text = say(about.text) || facts.offer || "";
  const values = about.values.map((item) => ({ title: say(item.title), text: say(item.text) })).filter((item) => item.title || item.text);
  return (
    <div className={floor}>
      <Container className="space-y-3 py-3 sm:space-y-4 sm:py-6">
        <div className={`grid overflow-hidden rounded-store bg-s-main text-s-on-main ${shown ? "md:grid-cols-2" : ""}`}>
          <div className="space-y-5 self-center p-6 sm:p-12">
            <h1 className="font-s-heading text-3xl leading-tight font-bold text-balance sm:text-5xl">{say(about.title) || facts.name}</h1>
            {text && <Paragraphs text={text} className="max-w-prose text-pretty opacity-90 sm:text-lg" />}
          </div>
          {shown && (
            <div className="flex items-end px-6 sm:px-10 md:pt-12">
              <div className={`aspect-[4/3] w-full overflow-hidden bg-s-bg md:aspect-square lg:aspect-[4/3] ${arch}`}>
                <Picture picture={shown} eager className="!rounded-none" />
              </div>
            </div>
          )}
        </div>
        {values.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {values.map((value, index) => (
              <li key={index} className={`space-y-1 p-6 ${counter}`}>
                {value.title && <h2 className="font-s-heading text-lg font-bold">{value.title}</h2>}
                {value.text && <p className="text-s-muted">{value.text}</p>}
              </li>
            ))}
          </ul>
        )}
      </Container>
    </div>
  );
}

/** The help desk: the ways to reach the store on one counter, the message form on another. */
export function Contact(props: Props) {
  const { settings, facts, language, text, contact } = props;
  const say = sayIn(props);
  const line = say(settings.contact.text);
  return (
    <div className={floor}>
      <Container className="space-y-6 py-8 sm:py-12">
        <div className="max-w-2xl space-y-2">
          <h1 className={pageTitle}>{say(settings.contact.title) || text("nav.contact")}</h1>
          {line && <Paragraphs text={line} className="text-s-muted" />}
        </div>
        <div className={`grid items-start gap-3 sm:gap-4 ${contact ? "lg:grid-cols-2" : "max-w-3xl"}`}>
          <div className={`space-y-4 p-5 sm:p-6 ${counter}`}>
            <ContactDetails contact={facts.contact} language={language} text={text} look={{ className: "divide-y divide-s-line", row: "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4 first:pt-0" }} />
            <Channels facts={facts} text={text} />
          </div>
          {/* The platform's form has its own frame. */}
          {contact && <div className={counter}>{contact}</div>}
        </div>
      </Container>
    </div>
  );
}

/** A policy, with the other three a press away beside it. */
export function Policy(props: Props & { policy: PolicyKey }) {
  const { policy, settings, text, href } = props;
  const written = sayIn(props)(settings.site.policies[policy]);
  return (
    <div className={floor}>
      <Container className="grid items-start gap-3 py-5 sm:gap-6 sm:py-10 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label={text("policies.label")} className={`overflow-x-auto p-2 [scrollbar-width:none] ${counter}`}>
          <ul className="flex lg:block">
            {POLICY_KEYS.map((key) => (
              <li key={key}>
                <a href={href(key)} aria-current={key === policy ? "page" : undefined} className="flex min-h-11 items-center rounded-store px-3 text-sm whitespace-nowrap transition hover:bg-s-soft focus-visible:outline-2 focus-visible:outline-s-main aria-[current=page]:bg-s-soft aria-[current=page]:font-bold">
                  {text(`policy.${key}`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className={`min-h-80 space-y-5 p-5 sm:p-10 ${counter}`}>
          <h1 className={pageTitle}>{text(`policy.${policy}`)}</h1>
          {written ? <Paragraphs text={written} className="max-w-prose" /> : <p className="text-s-muted">{text("policy.empty")}</p>}
        </article>
      </Container>
    </div>
  );
}

/** An address with nothing at it: three doors with its number in them, then the ways on. The search is in the header above. */
export function NotFound(props: Props) {
  const { settings, href, text, catalog } = props;
  const say = sayIn(props);
  const categories = (catalog?.categories ?? []).slice(1);
  return (
    <div className={`flex flex-col items-center gap-6 px-5 py-14 text-center sm:py-20 ${floor}`}>
      <p aria-hidden dir="ltr" className="flex items-end gap-3 font-s-heading text-6xl font-bold sm:text-7xl">
        {["4", "0", "4"].map((digit, index) => (
          <span key={index} className={`flex w-24 items-end justify-center pb-4 sm:w-28 ${arch} ${index === 1 ? "h-44 bg-s-accent text-s-on-accent" : "h-36 bg-s-main text-s-on-main"}`}>
            {digit}
          </span>
        ))}
      </p>
      <div className="max-w-lg space-y-2">
        <h1 className={pageTitle}>{say(settings.notFound.title) || text("notFound.title")}</h1>
        <p className="text-s-muted">{say(settings.notFound.text) || text("notFound.text")}</p>
      </div>
      <a href={href("home")} className={button}>
        {text("notFound.back")}
      </a>
      {categories.length > 0 && (
        <nav aria-label={text("catalog.categories")} className="max-w-2xl">
          <ul className="flex flex-wrap justify-center gap-2">
            {categories.map((item) => (
              <li key={item.href}>
                <a href={item.href} className={`inline-flex min-h-11 items-center px-4 text-sm font-medium transition hover:text-s-link focus-visible:outline-2 focus-visible:outline-s-main ${counter}`}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
