import { notFound } from "next/navigation";
import { readSite, readStore } from "@/lib/page-data";
import { accountAddress, inLanguage, usesOf } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";
import { PlatformFrame } from "@/components/platform-frame";

/** The same words for every store; drawn for each visit, as the account's other pages. */
export const dynamic = "force-dynamic";

const PARAGRAPHS = ["who", "kept", "signIn", "orders", "yours", "ask"] as const;

/**
 * What a shopper's account keeps and who answers for it (docs/features/commerce/shopper-accounts.md):
 * Orvistra's words, the same in every store (owner, 2026-12-20), apart from the store's own privacy
 * policy, which is the merchant's. Bracketed facts wait for the lawyer (legal 7.4, 7.5).
 */
export default async function AccountPrivacyPage({ params }: { params: Promise<{ store: string; lang: string }> }) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  // A template with no shoppers' accounts has none of their pages.
  if (!usesOf(site).accounts) notFound();
  const { t } = storefrontText(site.language);
  return (
    <PlatformFrame storeId={store.id} how="kept" lang={lang} base="" site={site} page="account">
    <main id="main" className="platform-page mx-auto w-full max-w-2xl flex-1 px-5 py-14 sm:px-8">
      <p>
        <a href={accountAddress(site)} className="underline underline-offset-4">
          {t("storefront.accountPrivacy.back")}
        </a>
      </p>
      <h1 className="mt-4 font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.accountPrivacy.title")}</h1>
      <div className="mt-6 space-y-4">
        {PARAGRAPHS.map((key) => (
          <p key={key}>{t(`storefront.accountPrivacy.${key}`, { store: site.facts.name })}</p>
        ))}
      </div>
    </main>
    </PlatformFrame>
  );
}
