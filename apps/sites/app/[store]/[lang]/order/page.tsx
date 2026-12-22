import { formatMoney, storeTimeZone, textIn } from "@orvistra/templates";
import { notFound } from "next/navigation";
import { checkOrderPayment, readOrder } from "@/lib/cart";
import { chatLink, discountLine, orderMessage, orderPaymentNote } from "@/lib/cart-rules";
import { readSite, readStore } from "@/lib/page-data";
import { inLanguage, productsAddress } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";
import { PlatformFrame } from "@/components/platform-frame";

/** One shopper's: drawn for each visit, never kept. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ store: string; lang: string }>; searchParams: Promise<{ ref?: string | string[]; token?: string | string[] }> };
const one = (value: string | string[] | undefined): string => [value ?? []].flat()[0] ?? "";

/**
 * A placed order, to whoever holds its link (docs/features/commerce/checkout.md): what was
 * ordered, the total and the order's state. Where the store takes orders by chat, a link sends
 * the order to its number, written in the page's language; the order exists whether or not it is sent.
 */
export default async function OrderPage({ params, searchParams }: Props) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  const { t } = storefrontText(site.language);
  const say = (text: { en: string; ar: string }) => textIn(text, site.language, site.facts.defaultLanguage);
  const asked = await searchParams;
  const read = await readOrder(store.id, one(asked.ref), one(asked.token));
  // Back from the gateway's page: the API asks the gateway where the payment stands. Its own read stands if that fails.
  const checked = read && read !== "failed" && read.status === "awaiting_payment" ? await checkOrderPayment(store.id, read.reference, one(asked.token)) : null;
  const order = checked && checked !== "failed" ? checked : read;
  const shell = (children: React.ReactNode) => (
    <PlatformFrame storeId={store.id} how="kept" lang={lang} base="" site={site} page="order">
      <main id="main" className="platform-page mx-auto w-full max-w-2xl flex-1 px-5 py-14 sm:px-8">{children}</main>
    </PlatformFrame>
  );
  if (order === null || order === "failed")
    return shell(
      <p role="alert">{t(order === null ? "storefront.order.missing" : "storefront.cart.loadFailed")}</p>,
    );

  const money = (amount: number) => formatMoney(amount, order.currency, order.minorUnits, site.language, site.facts.country);
  const when = new Intl.DateTimeFormat(site.language, { dateStyle: "medium", timeStyle: "short", timeZone: storeTimeZone(site.facts.country) });
  const fresh = order.status === "received";
  const pay = orderPaymentNote(order);
  const options = (list: Array<{ name: { en: string; ar: string }; value: { en: string; ar: string } }>) => list.map((option) => `${say(option.name)}: ${say(option.value)}`).join(" · ");
  const message = order.chatPhone
    ? chatLink(
        order.chatPhone,
        orderMessage(
          t("storefront.order.chat.message", { reference: order.reference, store: site.facts.name }),
          order.lines.map((line) => ({ quantity: line.quantity, title: say(line.title), options: options(line.options) })),
          t("storefront.order.chat.total", { total: money(order.total) }),
        ),
      )
    : null;
  return shell(
    <>
      <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{t(pay === "pay" ? "storefront.order.pay.title" : fresh ? "storefront.order.title" : "storefront.order.title.later")}</h1>
      {fresh && <p className="mt-3 text-s-muted">{t("storefront.order.intro")}</p>}
      {pay === "pay" && order.payment?.payUrl && (
        <section aria-labelledby="order-pay" className="mt-6 rounded-store border border-s-line p-5">
          <p id="order-pay">{t("storefront.order.pay.text", { time: when.format(new Date(order.payment.holdUntil)) })}</p>
          <p className="mt-4">
            <a href={order.payment.payUrl} rel="noopener noreferrer" className="inline-flex min-h-12 items-center rounded-store bg-s-main px-7 font-semibold text-s-on-main">
              {t("storefront.order.pay.button")}
            </a>
          </p>
        </section>
      )}
      {(pay === "ended" || pay === "failed") && (
        <p role="status" className="mt-6 rounded-store border border-s-line p-5">
          {t(pay === "ended" ? "storefront.order.pay.ended" : "storefront.order.pay.failed")}
        </p>
      )}
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="text-s-muted">{t("storefront.order.reference")}</dt>
        <dd dir="ltr" className="text-start font-semibold tracking-wider">
          {order.reference}
        </dd>
        <dt className="text-s-muted">{t("storefront.order.status")}</dt>
        <dd>{t(`storefront.order.status.${order.status as "received"}`)}</dd>
        {order.courier && (
          <>
            <dt className="text-s-muted">{t("storefront.order.courier")}</dt>
            <dd>{order.courier}</dd>
          </>
        )}
        {order.trackingNumber && (
          <>
            <dt className="text-s-muted">{t("storefront.order.trackingNumber")}</dt>
            <dd dir="ltr" className="text-start">
              {order.trackingNumber}
            </dd>
          </>
        )}
      </dl>

      {order.steps.length > 1 && (
        <section aria-labelledby="order-steps" className="mt-8">
          <h2 id="order-steps" className="font-semibold">
            {t("storefront.order.steps")}
          </h2>
          <ol className="mt-3 space-y-2">
            {order.steps.map((step) => (
              <li key={`${step.status}-${step.at}`} className="flex flex-wrap justify-between gap-x-4">
                <span>{t(`storefront.order.status.${step.status as "received"}`)}</span>
                <time dateTime={step.at} className="text-sm text-s-muted">
                  {when.format(new Date(step.at))}
                </time>
              </li>
            ))}
          </ol>
        </section>
      )}

      {message && (
        <section aria-labelledby="order-chat" className="mt-8 rounded-store border border-s-line p-5">
          <h2 id="order-chat" className="font-semibold">
            {t("storefront.order.chat.title")}
          </h2>
          <p className="mt-2 text-sm text-s-muted">{t("storefront.order.chat.text")}</p>
          <p className="mt-4">
            <a href={message} rel="noopener noreferrer" target="_blank" className="inline-flex min-h-12 items-center rounded-store bg-s-main px-7 font-semibold text-s-on-main">
              {t("storefront.order.chat.button")}
            </a>
          </p>
        </section>
      )}

      <ul className="mt-8 divide-y divide-s-line border-y border-s-line">
        {order.lines.map((line, at) => (
          <li key={at} className="flex justify-between gap-4 py-4">
            <div className="min-w-0 space-y-1">
              <p className="font-semibold">
                {line.quantity} × {say(line.title)}
              </p>
              {line.options.length > 0 && <p className="text-sm text-s-muted">{options(line.options)}</p>}
              {line.answers.map((answer) => (
                <p key={say(answer.label)} className="text-sm text-s-muted">
                  {say(answer.label)}: {answer.answer}
                </p>
              ))}
            </div>
            <p className="tabular-nums">{money(line.lineTotal)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2 tabular-nums">
        <div className="flex justify-between gap-4">
          <dt>{t("storefront.cart.subtotal")}</dt>
          <dd>{money(order.subtotal)}</dd>
        </div>
        {order.discount && (
          <div className="flex justify-between gap-4">
            <dt>{discountLine(t("storefront.cart.discount"), order.discount, say)}</dt>
            <dd>{money(-order.discount.amount)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt>
            {t("storefront.checkout.shipping")} · {say(order.way.name)}
          </dt>
          <dd>{order.shipping === 0 ? t("storefront.checkout.free") : money(order.shipping)}</dd>
        </div>
        <div className="flex justify-between gap-4 text-lg font-semibold">
          <dt>{t("storefront.checkout.total")}</dt>
          <dd>{money(order.total)}</dd>
        </div>
      </dl>
      {order.way.kind === "pickup" && order.way.pickupAddress && <p className="mt-4">{t("storefront.checkout.way.pickupAt", { address: say(order.way.pickupAddress) })}</p>}
      <p className="mt-4 text-sm text-s-muted">{t(pay === "cash" ? "storefront.checkout.cash" : pay === "paid" ? "storefront.order.pay.paid" : pay === "refund" ? "storefront.order.pay.refund" : pay === "refunded" ? "storefront.order.pay.refunded" : "storefront.checkout.pay.online.note")}</p>
      <p className="mt-6 text-sm text-s-muted">{t("storefront.order.keep")}</p>
      <p className="mt-6">
        <a href={productsAddress("", site)} className="underline underline-offset-4">
          {t("storefront.cart.continue")}
        </a>
      </p>
    </>,
  );
}
