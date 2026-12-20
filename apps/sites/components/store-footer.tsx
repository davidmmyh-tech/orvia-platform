import { storefrontText } from "@/lib/storefront-text";

/**
 * The foot of every page of a store (docs/features/sites/abuse-controls.md): the way to report
 * the store, and whose platform it runs on. Mounted by the store's layout, outside what a
 * template draws, so no template and no merchant can take it away. `reportHref` is null in a
 * preview: nothing is sent from one, so the words are there without the link. `accountHref`, the
 * shopper's account, is null there too, and has no words in its place.
 */
export function StoreFooter({ language, reportHref, accountHref }: { language: "en" | "ar"; reportHref: string | null; accountHref: string | null }) {
  const { t } = storefrontText(language);
  return (
    <footer aria-label={t("storefront.footer.label")} data-testid="store-footer" className="border-t border-s-line bg-s-bg">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4 text-xs text-s-muted sm:px-8">
        <p className="flex flex-wrap gap-x-6">
          {accountHref && (
            // The shopper's account in this store (shopper-accounts.md): the platform's, like the report link.
            <a href={accountHref} rel="nofollow" className="inline-flex min-h-9 items-center underline underline-offset-4 hover:text-s-ink">
              {t("storefront.footer.account")}
            </a>
          )}
          {reportHref ? (
            // The host's own path: the proxy sends it to this store's report page.
            <a href={reportHref} rel="nofollow" className="inline-flex min-h-9 items-center underline underline-offset-4 hover:text-s-ink">
              {t("storefront.footer.report")}
            </a>
          ) : (
            <span className="inline-flex min-h-9 items-center">{t("storefront.footer.report")}</span>
          )}
        </p>
        <p>{t("storefront.footer.poweredBy")}</p>
      </div>
    </footer>
  );
}
