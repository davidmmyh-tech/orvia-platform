import { textIn } from "../../kit/localized.ts";
import type { PolicyKey } from "../../kit/pages.ts";
import type { ViewProps } from "../../kit/view-types.ts";
import type { EssentialSettings } from "../schema.ts";
import { ButtonLink, Container, Paragraphs, Picture } from "./parts.tsx";

type Props = ViewProps<EssentialSettings>;
const titleClass = "font-s-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl";

export function About({ settings, facts, language, picture }: Props) {
  const say = (value: Parameters<typeof textIn>[0]) => textIn(value, language, facts.defaultLanguage);
  const { about } = settings;
  const shown = picture(about.picture);
  const text = say(about.text) || facts.offer || "";
  const values = about.values.map((item) => ({ title: say(item.title), text: say(item.text) })).filter((item) => item.title || item.text);
  return (
    <Container className="space-y-12 py-14 sm:py-20">
      <div className={`grid items-start gap-10 ${shown ? "lg:grid-cols-2" : ""}`}>
        <div className={`space-y-6 ${shown ? "" : "max-w-3xl"}`}>
          <h1 className={titleClass}>{say(about.title) || facts.name}</h1>
          {text && <Paragraphs text={text} className="text-lg text-s-muted" />}
        </div>
        {shown && (
          <div className="aspect-[4/3] w-full overflow-hidden rounded-s">
            <Picture picture={shown} eager />
          </div>
        )}
      </div>
      {values.length > 0 && (
        <ul className="grid gap-8 border-t border-s-line pt-10 sm:grid-cols-2 lg:grid-cols-3">
          {values.map((value, index) => (
            <li key={index} className="space-y-2">
              {value.title && <h2 className="font-s-heading text-lg font-semibold">{value.title}</h2>}
              {value.text && <p className="text-s-muted">{value.text}</p>}
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}

/** The ways to reach the business the brief lists. A handle that is a safe address is a link; anything else is shown as written. */
export function Contact({ settings, facts, language, text }: Props) {
  const say = (value: Parameters<typeof textIn>[0]) => textIn(value, language, facts.defaultLanguage);
  return (
    <Container className="max-w-3xl space-y-8 py-14 sm:py-20">
      <div className="space-y-4">
        <h1 className={titleClass}>{say(settings.contact.title) || text("nav.contact")}</h1>
        {say(settings.contact.text) && <Paragraphs text={say(settings.contact.text)} className="text-lg text-s-muted" />}
      </div>
      {facts.channels.length === 0 ? (
        <p className="rounded-s border border-s-line bg-s-soft p-5 text-s-muted">{text("contact.empty")}</p>
      ) : (
        <dl className="divide-y divide-s-line rounded-s border border-s-line">
          {facts.channels.map((item, index) => (
            <div key={index} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-4">
              <dt className="font-semibold capitalize">{item.channel.replaceAll("_", " ")}</dt>
              <dd className="text-s-muted">
                {/^https:\/\/\S+$/i.test(item.handle) ? (
                  <a href={item.handle} target="_blank" rel="noopener noreferrer" className="text-s-link underline underline-offset-4">
                    <bdi dir="ltr">{item.handle.replace(/^https:\/\/(www\.)?/i, "")}</bdi>
                  </a>
                ) : (
                  <bdi dir="ltr">{item.handle}</bdi>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Container>
  );
}

export function Policy({ policy, settings, facts, language, text }: Props & { policy: PolicyKey }) {
  const written = textIn(settings.site.policies[policy], language, facts.defaultLanguage);
  return (
    <Container className="max-w-3xl space-y-8 py-14 sm:py-20">
      <h1 className={titleClass}>{text(`policy.${policy}`)}</h1>
      {written ? <Paragraphs text={written} /> : <p className="rounded-s border border-s-line bg-s-soft p-5 text-s-muted">{text("policy.empty")}</p>}
    </Container>
  );
}

/** The store's own page for an address it has no page at: its header and footer around it, its words when it wrote any. */
export function NotFound({ settings, facts, language, href, text }: Props) {
  const say = (value: Parameters<typeof textIn>[0]) => textIn(value, language, facts.defaultLanguage);
  return (
    <Container className="flex max-w-2xl flex-col items-center gap-5 py-24 text-center">
      <p aria-hidden className="font-s-heading text-7xl font-semibold text-s-main opacity-30 sm:text-8xl">
        404
      </p>
      <h1 className={titleClass}>{say(settings.notFound.title) || text("notFound.title")}</h1>
      <p className="text-lg text-s-muted">{say(settings.notFound.text) || text("notFound.text")}</p>
      <ButtonLink href={href("home")}>{text("notFound.back")}</ButtonLink>
    </Container>
  );
}
