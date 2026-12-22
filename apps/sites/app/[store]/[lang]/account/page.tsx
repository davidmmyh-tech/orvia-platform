import { formatMoney, storeTimeZone, textIn } from "@orvistra/templates";
import { notFound } from "next/navigation";
import { ACCOUNT_PROBLEMS, type AccountProblem, addressText, readAccountStep } from "@/lib/account-rules";
import { readAccount } from "@/lib/cart";
import { readSite, readStore } from "@/lib/page-data";
import { accountAddress, accountPrivacyAddress, inLanguage, orderAddress, usesOf } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";
import { PlatformFrame } from "@/components/platform-frame";

/** One shopper's: drawn for each visit, never kept. */
export const dynamic = "force-dynamic";

const ACTION = "/api/account";
type Props = { params: Promise<{ store: string; lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (value: string | string[] | undefined): string | undefined => [value ?? []].flat()[0];
const link = "underline underline-offset-4";
const plainButton = "!bg-transparent !px-0 !text-s-ink underline underline-offset-4";

/**
 * A shopper's account in this store (docs/features/commerce/shopper-accounts.md). Signed out: an
 * email, then the code sent to it. Signed in: the store's orders placed with the email, the
 * saved addresses, the data to take away, deleting the account and signing out. No script:
 * every action is a form posted to `/api/account`, which comes back here.
 */
export default async function AccountPage({ params, searchParams }: Props) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  // A template with no shoppers' accounts has none of their pages.
  if (!usesOf(site).accounts) notFound();
  const { t } = storefrontText(site.language);
  const say = (text: { en: string; ar: string }) => textIn(text, site.language, site.facts.defaultLanguage);
  const asked = await searchParams;
  const problem = ACCOUNT_PROBLEMS.find((known) => known === one(asked.problem)) as AccountProblem | undefined;
  const page = accountAddress(site);
  const account = await readAccount(store.id);
  const hidden = (kind: string) => (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="page" value={page} />
    </>
  );
  const said = (
    <>
      {one(asked.done) === "deleted" && <p role="status" className="mt-6">{t("storefront.account.deleted")}</p>}
      {problem && (
        <p role="alert" className="mt-6">
          {t(`storefront.account.problem.${problem}`)}
        </p>
      )}
    </>
  );
  const privacy = (
    <p className="mt-10 text-sm text-s-muted">
      <a href={accountPrivacyAddress(site)} className={link}>
        {t("storefront.account.privacy")}
      </a>
    </p>
  );
  const shell = (children: React.ReactNode) => (
    <PlatformFrame storeId={store.id} how="kept" lang={lang} base="" site={site} page="account">
      <main id="main" className="platform-page mx-auto w-full max-w-2xl flex-1 px-5 py-14 sm:px-8">{children}</main>
    </PlatformFrame>
  );

  if (account === "failed")
    return shell(
      <>
        <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.account.title")}</h1>
        <p role="alert" className="mt-6">
          {t("storefront.account.loadFailed")}
        </p>
        <a href={page} className={`mt-4 inline-block ${link}`}>
          {t("storefront.account.retry")}
        </a>
      </>,
    );

  if (account === null) {
    const step = readAccountStep({ step: one(asked.step), email: one(asked.email) });
    return shell(
      <>
        <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.account.signIn.title")}</h1>
        <p className="mt-3 text-s-muted">{t("storefront.account.signIn.intro")}</p>
        {said}
        {step.step === "code" ? (
          <>
            <form method="post" action={ACTION} className="mt-8 space-y-4">
              {hidden("signIn")}
              <input type="hidden" name="email" value={step.email} />
              <p>{t("storefront.account.code.sent", { email: step.email })}</p>
              <label htmlFor="account-code">{t("storefront.account.code")}</label>
              <input id="account-code" name="code" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={20} required aria-invalid={problem === "code" ? true : undefined} />
              <button type="submit">{t("storefront.account.code.submit")}</button>
            </form>
            <form method="post" action={ACTION} className="mt-6">
              {hidden("ask")}
              <input type="hidden" name="email" value={step.email} />
              <button type="submit" className={plainButton}>
                {t("storefront.account.code.again")}
              </button>
            </form>
            <a href={page} className={`mt-3 inline-block ${link}`}>
              {t("storefront.account.code.otherEmail")}
            </a>
          </>
        ) : (
          <form method="post" action={ACTION} className="mt-8 space-y-4">
            {hidden("ask")}
            <label htmlFor="account-email">{t("storefront.account.email")}</label>
            <input id="account-email" name="email" type="email" autoComplete="email" dir="ltr" maxLength={254} required aria-invalid={problem === "email" ? true : undefined} />
            <button type="submit">{t("storefront.account.email.submit")}</button>
          </form>
        )}
        {privacy}
      </>,
    );
  }

  const when = new Intl.DateTimeFormat(site.language, { dateStyle: "medium", timeZone: storeTimeZone(site.facts.country) });
  if (readAccountStep({ step: one(asked.step) }).step === "delete")
    return shell(
      <>
        <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.account.delete.title")}</h1>
        <p className="mt-4">{t("storefront.account.delete.intro", { email: account.email })}</p>
        <p className="mt-3 text-s-muted">{t("storefront.account.delete.orders")}</p>
        {said}
        <form method="post" action={ACTION} className="mt-8 flex flex-wrap items-center gap-6">
          {hidden("delete")}
          <input type="hidden" name="confirm" value="yes" />
          <button type="submit">{t("storefront.account.delete.confirm")}</button>
          <a href={page} className={link}>
            {t("storefront.account.delete.keep")}
          </a>
        </form>
      </>,
    );

  return shell(
    <>
      <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.account.title")}</h1>
      <p className="mt-3 text-s-muted">
        {t("storefront.account.signedInAs")}{" "}
        <span dir="ltr" className="font-semibold text-s-ink">
          {account.email}
        </span>
      </p>
      {said}

      <section aria-labelledby="account-orders" className="mt-10">
        <h2 id="account-orders" className="text-xl font-semibold">
          {t("storefront.account.orders")}
        </h2>
        {account.orders.length === 0 ? (
          <p className="mt-3 text-s-muted">{t("storefront.account.orders.none")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-s-line border-y border-s-line">
            {account.orders.map((order) => (
              <li key={order.reference} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4">
                <span className="space-x-3 rtl:space-x-reverse">
                  {order.token ? (
                    <a href={orderAddress(site, order.reference, order.token)} dir="ltr" className={`font-semibold tracking-wider ${link}`}>
                      {order.reference}
                    </a>
                  ) : (
                    <span dir="ltr" className="font-semibold tracking-wider">
                      {order.reference}
                    </span>
                  )}
                  <time dateTime={order.placedAt} className="text-sm text-s-muted">
                    {when.format(new Date(order.placedAt))}
                  </time>
                </span>
                <span className="space-x-4 rtl:space-x-reverse">
                  <span>{t(`storefront.order.status.${order.status as "received"}`)}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(order.total, order.currency, order.minorUnits, site.language, site.facts.country)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="account-addresses" className="mt-10">
        <h2 id="account-addresses" className="text-xl font-semibold">
          {t("storefront.account.addresses")}
        </h2>
        {account.addresses.length === 0 ? (
          <p className="mt-3 text-s-muted">{t("storefront.account.addresses.none")}</p>
        ) : (
          <ul className="mt-4 divide-y divide-s-line border-y border-s-line">
            {account.addresses.map((saved) => {
              const shown = addressText(saved.address, say);
              return (
                <li key={saved.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <span>{shown}</span>
                  <form method="post" action={ACTION}>
                    {hidden("removeAddress")}
                    <input type="hidden" name="addressId" value={saved.id} />
                    <button type="submit" aria-label={t("storefront.account.addresses.removeNamed", { address: shown })} className={plainButton}>
                      {t("storefront.account.addresses.remove")}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="account-data" className="mt-10 space-y-3">
        <h2 id="account-data" className="text-xl font-semibold">
          {t("storefront.account.data")}
        </h2>
        <p>
          <a href={`${ACTION}?${new URLSearchParams({ page }).toString()}`} className={link}>
            {t("storefront.account.export")}
          </a>
        </p>
        <p>
          <a href={`${page}?step=delete`} className={link}>
            {t("storefront.account.delete")}
          </a>
        </p>
        <form method="post" action={ACTION}>
          {hidden("signOut")}
          <button type="submit" className={plainButton}>
            {t("storefront.account.signOut")}
          </button>
        </form>
      </section>
      {privacy}
    </>,
  );
}
