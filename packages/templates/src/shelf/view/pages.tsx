import { ListLinks } from "../../kit/catalog-parts.tsx";
import { textIn } from "../../kit/localized.ts";
import type { PolicyKey } from "../../kit/pages.ts";
import { ButtonLink, Channels, Paragraphs, Picture } from "../../kit/parts.tsx";
import type { ViewProps } from "../../kit/view-types.ts";
import type { ShelfSettings } from "../schema.ts";
import { ProductGrid, titleClass } from "./catalog.tsx";
import { Container } from "./chrome.tsx";

type Props = ViewProps<ShelfSettings>;
/** A setting's text in the page's language. */
const sayIn =
  ({ language, facts }: Props) =>
  (value: Parameters<typeof textIn>[0]) =>
    textIn(value, language, facts.defaultLanguage);

/** The home page: one line, a wide picture where there is one, and the products. A store that shows none yet says how to reach it. */
export function Home(props: Props) {
  const { settings, facts, href, picture, catalog, text } = props;
  const say = sayIn(props);
  const { hero } = settings.home;
  const line = say(hero.text) || facts.offer || "";
  const wide = picture(hero.picture);
  const products = catalog?.featured ?? [];
  return (
    <Container className="space-y-10 py-8 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-3 text-center">
        <h1 className="font-s-heading text-3xl font-medium text-balance sm:text-4xl">{say(hero.title) || facts.name}</h1>
        {line && <p className="text-s-muted text-pretty">{line}</p>}
      </div>
      {wide && <Wide picture={wide} />}
      {catalog && products.length > 0 ? (
        <section aria-label={text("catalog.title")} className="space-y-10">
          {/* The whole store and one category are the same list: nothing to choose between. */}
          {catalog.categories.length > 2 && <ListLinks centered label={text("catalog.categories")} links={catalog.categories} />}
          <ProductGrid items={products} name={facts.name} size={settings.cards.size} text={text} />
          <p className="text-center">
            <ButtonLink href={catalog.productsHref} tone="outline">
              {text("catalog.seeAll")}
            </ButtonLink>
          </p>
        </section>
      ) : (
        <p className="text-center">
          <ButtonLink href={href("contact")}>{text("nav.contact")}</ButtonLink>
        </p>
      )}
    </Container>
  );
}

function Wide({ picture }: { picture: Parameters<typeof Picture>[0]["picture"] }) {
  return (
    <div className="aspect-video w-full overflow-hidden rounded-store sm:aspect-[21/9]">
      <Picture picture={picture} eager sizes="100vw" />
    </div>
  );
}

export function About(props: Props) {
  const { settings, facts, picture } = props;
  const say = sayIn(props);
  const wide = picture(settings.about.picture);
  const story = say(settings.about.text) || facts.offer || "";
  return (
    <Container className="space-y-10 py-8 sm:py-10">
      {wide && <Wide picture={wide} />}
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className={titleClass}>{say(settings.about.title) || facts.name}</h1>
        {story && <Paragraphs text={story} className="text-s-muted" />}
      </div>
    </Container>
  );
}

export function Contact(props: Props) {
  const { settings, facts, text } = props;
  const say = sayIn(props);
  return (
    <Container className="py-8 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className={titleClass}>{say(settings.contact.title) || text("nav.contact")}</h1>
        {say(settings.contact.text) && <Paragraphs text={say(settings.contact.text)} className="text-s-muted" />}
        <Channels channels={facts.channels} text={text} />
      </div>
    </Container>
  );
}

export function Policy(props: Props & { policy: PolicyKey }) {
  const { policy, settings, text } = props;
  const written = sayIn(props)(settings.site.policies[policy]);
  return (
    <Container className="py-8 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className={titleClass}>{text(`policy.${policy}`)}</h1>
        {written ? <Paragraphs text={written} /> : <p className="border-y border-s-line py-5 text-s-muted">{text("policy.empty")}</p>}
      </div>
    </Container>
  );
}

/** The page for an address the store has no page at, in the platform's words, with the way back and to the products. */
export function NotFound({ href, text, catalog }: Props) {
  return (
    <Container className="flex flex-col items-center gap-5 py-20 text-center">
      <h1 className={titleClass}>{text("notFound.title")}</h1>
      <p className="text-s-muted">{text("notFound.text")}</p>
      <p className="flex flex-wrap justify-center gap-3">
        <ButtonLink href={href("home")}>{text("notFound.back")}</ButtonLink>
        {catalog?.open && (
          <ButtonLink href={catalog.productsHref} tone="outline">
            {text("nav.products")}
          </ButtonLink>
        )}
      </p>
    </Container>
  );
}
