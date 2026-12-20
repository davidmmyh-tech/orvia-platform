import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n";
import { formatCount } from "../../shared/order-rules";
import type { MerchantOrder } from "../../shared/orders.service";

/**
 * What a packer needs, on paper: the order, the shopper, where it goes, and each item with a box to
 * tick. Never a price or a cost. Shown only when printed: it sits on the page's body, and the print
 * rule in styles.css leaves it alone on the paper. UI only.
 */
export function PackingSheet({ order, label, place }: { order: MerchantOrder; label: (line: MerchantOrder["lines"][number]) => string; place: string }) {
  const { t, locale, dir } = useT();
  return createPortal(
    <div data-print-sheet="" dir={dir} lang={locale} className="hidden bg-white p-8 text-black print:block">
      <h1 className="text-xl font-semibold">{t("orders.sheet.title")}</h1>
      <p className="mt-1 text-lg" dir="ltr">
        {t("orders.sheet.order", { reference: order.reference })}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="font-medium">{t("orders.order.shopper")}</dt>
          <dd>{order.shopperName}</dd>
          <dd dir="ltr">{order.shopperPhone}</dd>
        </div>
        <div>
          <dt className="font-medium">{t("orders.order.address")}</dt>
          <dd>{place}</dd>
        </div>
      </dl>
      <table className="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-black">
            <th className="py-2 text-start">{t("orders.order.col.item")}</th>
            <th className="py-2 text-start">{t("orders.order.col.quantity")}</th>
            <th className="py-2 text-start">{t("orders.sheet.check")}</th>
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line) => (
            <tr key={line.id} className="border-b border-neutral-400">
              <td className="py-2">
                {label(line)}
                {line.sku && (
                  <span className="ms-2 text-neutral-600" dir="ltr">
                    {line.sku}
                  </span>
                )}
                {line.answers.map((answer) => (
                  <span key={answer.label.en} className="block text-neutral-700">
                    {answer.label[locale === "ar" ? "ar" : "en"] || answer.label.en}: {answer.answer}
                  </span>
                ))}
              </td>
              <td className="py-2 tabular-nums">{formatCount(line.quantity, locale)}</td>
              <td className="py-2">
                <span aria-hidden className="inline-block size-4 border border-black" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {order.note && <p className="mt-4 text-sm">{t("orders.order.shopperNote")}: {order.note}</p>}
    </div>,
    document.body,
  );
}
