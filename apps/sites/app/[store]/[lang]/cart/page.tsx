import { formatMoney, textIn } from "@orvistra/templates";
import { notFound } from "next/navigation";
import { readCart } from "@/lib/cart";
import { CART_PROBLEMS, type CartProblem, discountLine } from "@/lib/cart-rules";
import { CART_ACTION, catalogAddress, pictureFactsOf } from "@/lib/catalog-view";
import { readSite, readStore } from "@/lib/page-data";
import { shownPicture } from "@/lib/picture-addresses";
import { settings } from "@/lib/settings";
import { cartAddress, checkoutAddress, inLanguage } from "@/lib/site";
import { storefrontText } from "@/lib/storefront-text";

/** One shopper's: drawn for each visit, never kept. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ store: string; lang: string }>; searchParams: Promise<{ problem?: string | string[] }> };

/**
 * The shopper's cart (docs/features/commerce/checkout.md): the platform's page, in the store's
 * language and look. Every line priced now; one that can no longer be bought is shown and left
 * out. Changing a quantity or removing a line, and a discount code, are plain forms: the page has
 * no script. The discount shown is the one the API applies.
 */
export default async function CartPage({ params, searchParams }: Props) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  const { t } = storefrontText(site.language);
  const say = (text: { en: string; ar: string }) => textIn(text, site.language, site.facts.defaultLanguage);
  const asked = [(await searchParams).problem ?? []].flat()[0];
  const problem = CART_PROBLEMS.find((known) => known === asked) as CartProblem | undefined;
  const here = cartAddress(site);
  const products = catalogAddress({ base: "", site }, { page: "products" });
  const cart = await readCart(store.id);

  const heading = <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.cart.title")}</h1>;
  if (cart === "failed")
    return (
      <main id="main" className="platform-page mx-auto w-full max-w-3xl flex-1 px-5 py-14 sm:px-8">
        {heading}
        <p role="alert" className="mt-6">
          {t("storefront.cart.loadFailed")}
        </p>
        <p className="mt-4">
          <a href={here} className="underline underline-offset-4">
            {t("storefront.cart.retry")}
          </a>
        </p>
      </main>
    );

  const money = (amount: number) => (cart.currency ? formatMoney(amount, cart.currency, cart.minorUnits, site.language, site.facts.country) : "");
  const pictures = pictureFactsOf(cart.pictureFacts, settings().publicFilesDir !== null);
  return (
    <main id="main" className="platform-page mx-auto w-full max-w-3xl flex-1 px-5 py-14 sm:px-8">
      {heading}
      {/* What went wrong with the last change, in a place kept above the lines. */}
      {problem && (
        <p role="alert" className="mt-6">
          {t(`storefront.cart.problem.${problem}`)}
        </p>
      )}
      {cart.lines.length === 0 ? (
        <div className="mt-8 space-y-4">
          <p>{t("storefront.cart.empty")}</p>
          <a href={products} className="underline underline-offset-4">
            {t("storefront.cart.empty.link")}
          </a>
        </div>
      ) : (
        <>
          <ul className="mt-8 divide-y divide-s-line border-y border-s-line">
            {cart.lines.map((line) => {
              const title = say(line.title);
              const picture = line.picture && Object.hasOwn(pictures, line.picture) ? shownPicture("", line.picture, pictures[line.picture]!) : null;
              const gone = line.state === "unavailable";
              return (
                <li key={line.id} className="flex flex-wrap gap-4 py-5">
                  <div className="size-20 shrink-0 overflow-hidden rounded-store bg-s-soft">
                    {/* The copies are already sized: the store's pages draw plain pictures, as the templates do. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {picture && <img src={picture.src} srcSet={picture.srcSet} sizes="5rem" width={picture.width ?? undefined} height={picture.height ?? undefined} alt="" className="size-full object-cover" />}</div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <a href={catalogAddress({ base: "", site }, { page: "product", slug: line.productSlug, key: line.productKey })} className={`font-semibold ${gone ? "text-s-muted line-through" : ""}`}>
                      {title}
                    </a>
                    {line.options.length > 0 && <p className="text-sm text-s-muted">{line.options.map((option) => `${say(option.name)}: ${say(option.value)}`).join(" · ")}</p>}
                    {line.answers.map((answer) => (
                      <p key={say(answer.label)} className="text-sm text-s-muted">
                        {say(answer.label)}: {answer.answer}
                      </p>
                    ))}
                    {gone && <p className="text-sm">{t("storefront.cart.line.unavailable")}</p>}
                    {line.state === "fewer_left" && <p className="text-sm">{t("storefront.cart.line.fewer", { count: line.counted })}</p>}
                    <div className="flex flex-wrap items-end gap-3 pt-2">
                      {!gone && (
                        <form method="post" action={CART_ACTION} className="flex items-end gap-2">
                          <input type="hidden" name="lineId" value={line.id} />
                          <input type="hidden" name="next" value={here} />
                          <input name="quantity" type="number" inputMode="numeric" min={1} max={99} defaultValue={line.quantity} aria-label={t("storefront.cart.quantityOf", { title })} className="!my-0 !w-20" />
                          <button type="submit" className="!bg-transparent !px-3 !text-s-ink underline underline-offset-4">
                            {t("storefront.cart.update")}
                          </button>
                        </form>
                      )}
                      <form method="post" action={CART_ACTION}>
                        <input type="hidden" name="lineId" value={line.id} />
                        <input type="hidden" name="quantity" value="0" />
                        <input type="hidden" name="next" value={here} />
                        <button type="submit" aria-label={t("storefront.cart.removeNamed", { title })} className="!bg-transparent !px-3 !text-s-ink underline underline-offset-4">
                          {t("storefront.cart.remove")}
                        </button>
                      </form>
                    </div>
                  </div>
                  <p className="font-semibold tabular-nums">{gone ? "" : money(line.lineTotal)}</p>
                </li>
              );
            })}
          </ul>
          <div className="mt-6 flex items-baseline justify-between gap-4">
            <span>{t("storefront.cart.subtotal")}</span>
            <span className="text-lg font-semibold tabular-nums">{money(cart.subtotal)}</span>
          </div>
          {cart.discount && (
            <div className="mt-2 flex items-baseline justify-between gap-4">
              <span>{discountLine(t("storefront.cart.discount"), cart.discount, say)}</span>
              <span className="font-semibold tabular-nums">{money(-cart.discount.amount)}</span>
            </div>
          )}
          {/* A code: typed in, or the one in the cart with what it does and a way to take it out. */}
          <div className="mt-6 border-t border-s-line pt-4">
            {cart.code ? (
              <form method="post" action={CART_ACTION} className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="text-sm">{t(`storefront.cart.code.${cart.code.state}`, { code: cart.code.code, amount: cart.code.minimumSubtotal === null ? "" : money(cart.code.minimumSubtotal) })}</p>
                <input type="hidden" name="removeCode" value="1" />
                <input type="hidden" name="next" value={here} />
                <button type="submit" className="!bg-transparent !px-3 !text-s-ink underline underline-offset-4">
                  {t("storefront.cart.code.remove")}
                </button>
              </form>
            ) : (
              <form method="post" action={CART_ACTION} className="flex flex-wrap items-end gap-2">
                <p className="!my-0">
                  <label htmlFor="cart-code">{t("storefront.cart.code.label")}</label>
                  <br />
                  <input id="cart-code" name="code" required maxLength={32} autoComplete="off" autoCapitalize="characters" dir="ltr" className="!my-0 !w-48" />
                </p>
                <input type="hidden" name="next" value={here} />
                <button type="submit" className="!bg-transparent !px-3 !text-s-ink underline underline-offset-4">
                  {t("storefront.cart.code.apply")}
                </button>
              </form>
            )}
          </div>
          {cart.blocked === "no_way" ? (
            <p className="mt-6">{t("storefront.cart.noWay")}</p>
          ) : cart.blocked === "nothing_available" ? (
            <p className="mt-6">{t("storefront.cart.nothing")}</p>
          ) : (
            <>
              <p className="mt-2 text-sm text-s-muted">{t("storefront.cart.shippingLater")}</p>
              <p className="mt-6">
                <a href={checkoutAddress(site)} className="inline-flex min-h-12 items-center rounded-store bg-s-main px-7 font-semibold text-s-on-main">
                  {t("storefront.cart.checkout")}
                </a>
              </p>
            </>
          )}
          <p className="mt-6">
            <a href={products} className="underline underline-offset-4">
              {t("storefront.cart.continue")}
            </a>
          </p>
        </>
      )}
    </main>
  );
}
