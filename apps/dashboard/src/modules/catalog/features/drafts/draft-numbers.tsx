import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { formatMoney } from "../../shared/catalog-rules";
import type { Catalog, ProductDraft, ProductProposal } from "../../shared/catalog.service";
import { Fact } from "../../shared/parts";

type Change = NonNullable<ProductDraft["product"]>["price"];

/**
 * A draft's price and stock as rows of a summary (commerce/store-manager.md, The price and the
 * stock), the same on the chat's card and in the review dialog. For a new product, the number, or
 * that none was written. For one that exists, what approving does to it, as the API says
 * (`product`): what it is now and what it becomes, or that it stays and why, so nobody approves a
 * number that would not change. UI only.
 */
export function DraftNumbers({ draft, proposal, catalog }: { draft: ProductDraft; proposal: ProductProposal; catalog: Catalog }) {
  const { t, locale } = useT();
  const money = (value: number) => formatMoney(value, catalog.currency, catalog.minorUnits, locale);
  const count = (value: number) => new Intl.NumberFormat(locale).format(value);
  const { product } = draft;
  return (
    <>
      <Fact label={t("catalog.draft.review.price")}>
        {product ? <Changed what="price" change={product.price} to={proposal.price} write={money} /> : <Written value={proposal.price} none={t("catalog.draft.review.noPrice")} write={money} />}
      </Fact>
      <Fact label={t("catalog.draft.review.stock")}>
        {product ? <Changed what="stock" change={product.stock} to={proposal.stock} write={count} /> : <Written value={proposal.stock} none={t("catalog.draft.review.noStock")} write={count} />}
      </Fact>
    </>
  );
}

const Written = ({ value, none, write }: { value: number | null; none: string; write: (value: number) => string }) => <span className="tabular-nums">{value === null ? none : write(value)}</span>;

function Changed({ what, change: { from, effect }, to, write }: { what: "price" | "stock"; change: Change; to: number | null; write: (value: number) => string }) {
  const { t } = useT();
  const said = (text: ReactNode) => <span className="block text-[13px] font-normal text-muted-foreground">{text}</span>;
  if (effect === "kept") return said(t(`catalog.draft.number.kept.${what}`));
  if (effect === null || to === null) return said(from === null ? t("catalog.draft.number.same") : <span className="tabular-nums">{t("catalog.draft.number.stays", { value: write(from) })}</span>);
  return (
    <>
      <span className="inline-flex flex-wrap items-center justify-end gap-x-1.5 tabular-nums">
        {from !== null && (
          <>
            <span className="font-normal text-muted-foreground">{write(from)}</span>
            <ArrowRight aria-hidden className="size-3.5 text-muted-foreground rtl:-scale-x-100" />
            <span className="sr-only">{t("catalog.draft.number.becomes")}</span>
          </>
        )}
        <span>{write(to)}</span>
      </span>
      {effect === "fills" && said(t(`catalog.draft.number.fills.${what}`))}
    </>
  );
}
