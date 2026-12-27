import type { CartLineView, CartPageView } from "../../kit/cart.ts";
import { CartCodeForm, CartForms, CartQuantityForm, CartRemoveForm } from "../../kit/cart-parts.tsx";
import { PicturePlaceholder } from "../../kit/parts.tsx";
import { arch, Awning, button, Container, counter, floor, pageTitle, quietLink, tint, WholePicture } from "./parts.tsx";

const field = "h-11 rounded-store border border-s-line bg-s-bg px-3 focus-visible:outline-2 focus-visible:outline-s-main disabled:opacity-60";
const quiet = `${quietLink} text-sm disabled:pointer-events-none disabled:opacity-60`;

/**
 * Bazaar's cart (docs/features/commerce/checkout.md, "The cart page"): each line on a counter, and
 * the till beside them under its awning. Every word and amount is the platform's; the forms are
 * the kit's.
 */
export function CartView({ cart }: { cart: CartPageView }) {
  const { words } = cart;
  if (cart.state !== "filled")
    return (
      <main id="main" className={`flex flex-col items-center justify-center px-5 py-20 text-center ${floor}`}>
        <span aria-hidden className={`mb-8 flex h-40 w-32 items-end justify-center pb-8 text-s-link ${arch} ${tint}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" className="size-16 rtl:-scale-x-100">
            <path d="M2.5 4h2.6l2.4 11.2h10.4L20.5 7.5H6" />
            <circle cx="8.6" cy="19.2" r="1.3" />
            <circle cx="16.8" cy="19.2" r="1.3" />
          </svg>
        </span>
        <h1 className={pageTitle}>{words.title}</h1>
        {cart.problem && <Problem>{cart.problem}</Problem>}
        <p role={cart.state === "failed" ? "alert" : undefined} className="mt-3 max-w-md text-s-muted">
          {cart.state === "failed" ? words.loadFailed : words.empty}
        </p>
        <a href={cart.state === "failed" ? cart.here : cart.productsHref} className={`mt-6 ${button}`}>
          {cart.state === "failed" ? words.retry : words.emptyLink}
        </a>
      </main>
    );
  return (
    <main id="main" className={floor}>
      <Container className="space-y-4 py-5 sm:py-8">
        <h1 className={pageTitle}>{words.title}</h1>
        {cart.problem && <Problem>{cart.problem}</Problem>}
        <CartForms cart={cart}>
          <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <ul className="space-y-2 sm:space-y-3">
              {cart.lines.map((line) => (
                <Line key={line.id} cart={cart} line={line} />
              ))}
            </ul>
            <aside aria-label={words.subtotal} className={`overflow-hidden lg:sticky lg:top-24 ${counter}`}>
              <Awning />
              <div className="space-y-4 p-5 pt-3">
                <dl className="space-y-2">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="font-medium">{words.subtotal}</dt>
                    <dd className="text-2xl font-bold tabular-nums">{cart.subtotal}</dd>
                  </div>
                  {cart.discount && (
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                      <dt className="text-s-muted">{cart.discount.label}</dt>
                      <dd className="font-bold tabular-nums">{cart.discount.amount}</dd>
                    </div>
                  )}
                </dl>
                {cart.shippingNote && <p className="text-sm text-s-muted">{cart.shippingNote}</p>}
                <CartCodeForm cart={cart} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-s-line pt-4" labelClassName="w-full text-sm font-medium" inputClassName={`${field} min-w-0 flex-1 uppercase`} buttonClassName={quiet} noteClassName="w-full text-sm" />
                {cart.blocked && <p className="text-sm">{cart.blocked}</p>}
                {cart.checkoutHref && (
                  <a href={cart.checkoutHref} className={`w-full ${button}`}>
                    {words.checkout}
                  </a>
                )}
                <p className="text-center">
                  <a href={cart.productsHref} className={quiet}>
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

const Problem = ({ children }: { children: string }) => (
  <p role="alert" className="mt-3 rounded-store bg-s-accent px-4 py-3 text-sm font-medium text-s-on-accent">
    {children}
  </p>
);

/** One line: its picture whole, its name and choices, its quantity and its total. */
function Line({ cart, line }: { cart: CartPageView; line: CartLineView }) {
  return (
    <li className={`grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 p-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:p-4 ${counter}`}>
      <a href={line.href} tabIndex={-1} aria-hidden className={`block aspect-square overflow-hidden rounded-store ${line.gone ? "opacity-40 grayscale" : ""}`}>
        {line.picture ? <WholePicture picture={line.picture} sizes="7rem" /> : <PicturePlaceholder name={line.title} className="[&_span]:!text-4xl" />}
      </a>
      <div className="flex min-w-0 flex-col items-start gap-1">
        <a href={line.href} className={`line-clamp-3 font-medium underline-offset-4 hover:underline ${line.gone ? "text-s-muted line-through" : ""}`}>
          {line.title}
        </a>
        {line.details.map((detail) => (
          <p key={detail} className="text-sm text-s-muted">
            {detail}
          </p>
        ))}
        {line.note && <p className="text-sm font-medium">{line.note}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-2">
          <CartQuantityForm cart={cart} line={line} className="flex items-center gap-2" inputClassName={`${field} w-16 text-center tabular-nums`} buttonClassName={quiet} />
          <CartRemoveForm cart={cart} line={line} buttonClassName={quiet} />
        </div>
      </div>
      <p className="col-start-2 text-lg font-bold tabular-nums sm:col-start-auto sm:text-end">{line.total}</p>
    </li>
  );
}
