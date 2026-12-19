import { t, type LegalDocument, type Locale } from "@orvistra/content";

type LegalPageProps = {
  doc: LegalDocument;
  locale: Locale;
};

/** Renders a privacy or terms document. Sections come from the content package. */
export function LegalPage({ doc, locale }: LegalPageProps) {
  return (
    <article className="mx-auto max-w-[720px] px-6 py-16 md:py-24">
      <header className="flex flex-col gap-4 border-b border-border pb-10">
        <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-[-0.03em] md:text-5xl">
          {t(doc.title, locale)}
        </h1>
        <p className="text-sm text-muted-foreground">{t(doc.updated, locale)}</p>
        <p className="text-lg leading-relaxed text-muted-foreground">{t(doc.intro, locale)}</p>
      </header>

      <div className="flex flex-col gap-10 pt-10">
        {doc.sections.map((section, index) => (
          <section key={index} className="flex flex-col gap-3">
            <h2 className="font-display text-2xl font-semibold">{t(section.heading, locale)}</h2>
            {section.paragraphs.map((paragraph, i) => (
              <p key={i} className="leading-relaxed text-foreground/80">
                {t(paragraph, locale)}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
