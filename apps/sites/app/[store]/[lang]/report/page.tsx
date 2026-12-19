import { notFound } from "next/navigation";
import { ReportForm } from "@/components/report-form";
import { readStore } from "@/lib/page-data";
import { REPORT_NOTE_MAX } from "@/lib/report-rules";
import { storefrontText } from "@/lib/storefront-text";

/**
 * Where a visitor reports the store (docs/features/sites/abuse-controls.md), reached from the
 * footer of every page. In the store's language and colours; the platform's own page, drawn by no template.
 */
export default async function ReportPage({ params }: { params: Promise<{ store: string; lang: string }> }) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  // The language of the page the visitor came from, when the store has it.
  const { t } = storefrontText(store.languages.find((language) => language === lang) ?? store.language);
  return (
    <main id="main" className="platform-page mx-auto w-full max-w-2xl flex-1 px-5 py-14 sm:px-8">
      <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.report.title")}</h1>
      <p className="mt-3 text-s-muted">{t("storefront.report.intro")}</p>
      <ReportForm
        text={{
          reasonLabel: t("storefront.report.reason.label"),
          reasons: {
            scam: t("storefront.report.reason.scam"),
            illegal_products: t("storefront.report.reason.illegal_products"),
            counterfeit: t("storefront.report.reason.counterfeit"),
            offensive: t("storefront.report.reason.offensive"),
            other: t("storefront.report.reason.other"),
          },
          reasonRequired: t("storefront.report.reason.required"),
          noteLabel: t("storefront.report.note.label"),
          noteHint: t("storefront.report.note.hint", { max: REPORT_NOTE_MAX }),
          emailLabel: t("storefront.report.email.label"),
          emailHint: t("storefront.report.email.hint"),
          emailInvalid: t("storefront.report.email.invalid"),
          send: t("storefront.report.send"),
          doneTitle: t("storefront.report.done.title"),
          doneText: t("storefront.report.done.text"),
          failed: t("storefront.report.failed"),
          tooMany: t("storefront.report.tooMany"),
          back: t("storefront.report.back"),
        }}
      />
    </main>
  );
}
