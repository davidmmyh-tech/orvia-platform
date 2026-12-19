import { t, type ContactPage, type Locale } from "@orvistra/content";

type ContactPageProps = {
  page: ContactPage;
  locale: Locale;
};

export function ContactPageView({ page, locale }: ContactPageProps) {
  return (
    <section className="mx-auto max-w-[720px] px-6 py-16 md:py-24">
      <div className="flex flex-col gap-4 border-b border-border pb-10">
        <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-[-0.03em] md:text-5xl">
          {t(page.title, locale)}
        </h1>
        <p className="text-lg leading-relaxed text-muted-foreground">{t(page.subtitle, locale)}</p>
      </div>

      <dl className="grid gap-8 pt-10">
        {page.channels.map((channel, index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <dt className="text-sm font-semibold text-muted-foreground">{t(channel.label, locale)}</dt>
            <dd className="text-lg text-foreground">{t(channel.value, locale)}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-12 rounded-2xl border border-border bg-card p-5 text-sm leading-relaxed text-muted-foreground">
        {t(page.note, locale)}
      </p>
    </section>
  );
}
