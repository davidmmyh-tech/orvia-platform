import type { CartLineView, CartPageView } from "../../kit/cart.ts";
import { CartCodeForm, CartForms, CartQuantityForm, CartRemoveForm } from "../../kit/cart-parts.tsx";
import { PicturePlaceholder } from "../../kit/parts.tsx";
import { Beam, button, Container, pageTitle, quietLink } from "./parts.tsx";

const field = "h-11 rounded-store border border-s-line bg-s-bg px-3 text-s-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:opacity-60";

/**
 * Premiere's cart (docs/features/commerce/checkout.md, "The cart page"): what is bought, its
 * picture large as the product is the whole store, and beside it the total as a ticket, torn from
 * its stub at the dashes. Every word and amount is the platform's; the forms are the kit's.
 */
export function CartView({ cart }: { cart: CartPageView }) {
  const { words } = cart;
  if (cart.state !== "filled")
    return (
      <main id="main" className="relative isolate -mt-14 flex flex-1 flex-col items-center justify-center gap-6 overflow-hidden px-5 py-32 text-center">
        <Beam />
        <h1 className={pageTitle}>{words.title}</h1>
        {cart.problem && <p role="alert">{cart.problem}</p>}
        <p role={cart.state === "failed" ? "alert" : undefined} className="max-w-md text-lg text-s-muted">
          {cart.state === "failed" ? words.loadFailed : words.empty}
        </p>
        <a href={cart.state === "failed" ? cart.here : cart.productsHref} className={button}>
          {cart.state === "failed" ? words.retry : words.emptyLink}
        </a>
      </main>
    );
  return (
    <main id="main" className="relative isolate -mt-14 flex-1 overflow-clip">
      <Beam />
      <Container className="space-y-12 pt-28 pb-24 sm:pt-36 sm:pb-32">
        <h1 className={pageTitle}>{words.title}</h1>
        {cart.problem && (
          <p role="alert" className="max-w-2xl rounded-store bg-s-soft px-5 py-4">
            {cart.problem}
          </p>
        )}
        <CartForms cart={cart}>
          <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-20">
            <ul className="space-y-10">
              {cart.lines.map((line) => (
                <Line key={line.id} cart={cart} line={line} />
              ))}
            </ul>
            <aside aria-label={words.subtotal} className="overflow-hidden rounded-store bg-s-soft lg:sticky lg:top-24">
              <div className="space-y-5 p-7">
                <dl className="space-y-3">
                  <div className="space-y-1">
                    <dt className="text-s-muted">{words.subtotal}</dt>
                    <dd className="font-s-heading text-4xl font-semibold tracking-tight tabular-nums">{cart.subtotal}</dd>
                  </div>
                  {cart.discount && (
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                      <dt className="text-s-muted">{cart.discount.label}</dt>
                      <dd className="tabular-nums">{cart.discount.amount}</dd>
                    </div>
                  )}
                </dl>
                {cart.shippingNote && <p className="text-sm text-s-muted">{cart.shippingNote}</p>}
                <CartCodeForm cart={cart} className="flex flex-wrap items-center gap-x-4 gap-y-2" labelClassName="w-full text-sm text-s-muted" inputClassName={`${field} min-w-0 flex-1`} buttonClassName={quietLink} noteClassName="w-full text-sm" />
              </div>
              {/* Where the stub is torn off: the dashes between two notches in the ticket's edge. */}
              <div aria-hidden className="relative border-t-2 border-dashed border-s-line">
                <span className="absolute -start-3 -top-[0.8125rem] size-6 rounded-full bg-s-bg" />
                <span className="absolute -end-3 -top-[0.8125rem] size-6 rounded-full bg-s-bg" />
              </div>
              <div className="space-y-3 p-7">
                {cart.blocked && <p className="text-sm">{cart.blocked}</p>}
                {cart.checkoutHref && (
                  <a href={cart.checkoutHref} className={`${button} w-full`}>
                    {words.checkout}
                  </a>
                )}
                <p className="text-center">
                  <a href={cart.productsHref} className={quietLink}>
                    {words.continue}
                  </a>
                </p>
              </div>
            </aside>
          </div>
        </CartForms>
      </Container>
    </main>
  );
}

function Line({ cart, line }: { cart: CartPageView; line: CartLineView }) {
  return (
    <li className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-6 gap-y-4 sm:grid-cols-[minmax(12rem,2fr)_3fr] sm:items-center sm:gap-x-10">
      <a href={line.href} tabIndex={-1} aria-hidden className={`block aspect-square overflow-hidden rounded-store bg-s-soft ${line.gone ? "opacity-40 grayscale" : ""}`}>
        {line.picture ? <img src={line.picture.src} {...(line.picture.srcSet ? { srcSet: line.picture.srcSet, sizes: "(min-width: 640px) 20rem, 7rem" } : {})} alt="" width={line.picture.width ?? undefined} height={line.picture.height ?? undefined} className="size-full object-cover" /> : <PicturePlaceholder name={line.title} />}
      </a>
      <div className="min-w-0 space-y-2">
        <a href={line.href} className={`font-s-heading text-2xl leading-tight font-semibold tracking-tight underline-offset-8 hover:underline sm:text-4xl ${line.gone ? "text-s-muted line-through" : ""}`}>
          {line.title}
        </a>
        {line.details.map((detail) => (
          <p key={detail} className="text-s-muted">
            {detail}
          </p>
        ))}
        {line.total && <p className="text-lg tabular-nums">{line.total}</p>}
        {line.note && <p className="text-sm">{line.note}</p>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2">
          <CartQuantityForm cart={cart} line={line} className="flex items-center gap-4" inputClassName={`${field} w-20 tabular-nums`} buttonClassName={quietLink} />
          <CartRemoveForm cart={cart} line={line} buttonClassName={quietLink} />
        </div>
      </div>
    </li>
  );
}
