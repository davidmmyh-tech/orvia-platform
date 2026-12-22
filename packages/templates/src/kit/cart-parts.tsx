import { CART_CODE_MAX, CART_QUANTITY_MAX, type CartLineView, type CartPageView } from "./cart.ts";

/**
 * The cart's forms, the same in every template (docs/features/commerce/checkout.md): plain forms the
 * store's host takes, with no script, then shows the cart again. A template places them and gives
 * them its look through the class names; what they send is the platform's. In the demo and a
 * preview they are drawn and switched off (`CartForms`).
 */

/** Every form of the cart, switched off where nothing may be sent. */
export function CartForms({ cart, children }: { cart: CartPageView; children: React.ReactNode }) {
  return (
    <fieldset disabled={!cart.actions} className="contents">
      {children}
    </fieldset>
  );
}

const Back = ({ cart }: { cart: CartPageView }) => <input type="hidden" name="next" value={cart.here} />;

/** A line's quantity and the button that sets it. Nothing for a line that is gone. */
export function CartQuantityForm({ cart, line, className = "", inputClassName = "", buttonClassName = "" }: { cart: CartPageView; line: CartLineView; className?: string; inputClassName?: string; buttonClassName?: string }) {
  if (line.gone) return null;
  return (
    <form method="post" action={cart.action} className={className}>
      <input type="hidden" name="lineId" value={line.id} />
      <Back cart={cart} />
      <input name="quantity" type="number" inputMode="numeric" min={1} max={CART_QUANTITY_MAX} defaultValue={line.quantity} aria-label={line.quantityLabel} className={inputClassName} />
      <button type="submit" className={buttonClassName}>
        {cart.words.update}
      </button>
    </form>
  );
}

/** Takes a line out of the cart. `children`: what the button shows (its word by default); its name is always the line's. */
export function CartRemoveForm({ cart, line, className = "", buttonClassName = "", children }: { cart: CartPageView; line: CartLineView; className?: string; buttonClassName?: string; children?: React.ReactNode }) {
  return (
    <form method="post" action={cart.action} className={className}>
      <input type="hidden" name="lineId" value={line.id} />
      <input type="hidden" name="quantity" value="0" />
      <Back cart={cart} />
      <button type="submit" aria-label={line.removeLabel} className={buttonClassName}>
        {children ?? cart.words.remove}
      </button>
    </form>
  );
}

/** A discount code: the field to type one, or the one in the cart with what it does and a way to take it out. */
export function CartCodeForm({ cart, className = "", labelClassName = "", inputClassName = "", buttonClassName = "", noteClassName = "" }: { cart: CartPageView; className?: string; labelClassName?: string; inputClassName?: string; buttonClassName?: string; noteClassName?: string }) {
  if (cart.code)
    return (
      <form method="post" action={cart.action} className={className}>
        <p className={noteClassName}>{cart.code.note}</p>
        <input type="hidden" name="removeCode" value="1" />
        <Back cart={cart} />
        <button type="submit" className={buttonClassName}>
          {cart.words.codeRemove}
        </button>
      </form>
    );
  return (
    <form method="post" action={cart.action} className={className}>
      <label htmlFor="cart-code" className={labelClassName}>
        {cart.words.codeLabel}
      </label>
      <input id="cart-code" name="code" required maxLength={CART_CODE_MAX} autoComplete="off" autoCapitalize="characters" dir="ltr" className={inputClassName} />
      <Back cart={cart} />
      <button type="submit" className={buttonClassName}>
        {cart.words.codeApply}
      </button>
    </form>
  );
}

/**
 * The plain cart page, for a template that draws none of its own: a list of lines, the subtotal, the
 * code and the way to the checkout, on the store's colours and fonts. Its own `<main>`.
 */
export function CartPage({ cart }: { cart: CartPageView }) {
  const { words } = cart;
  const link = "underline underline-offset-4";
  const quiet = "!bg-transparent !px-3 !text-s-ink underline underline-offset-4";
  return (
    <main id="main" className="platform-page mx-auto w-full max-w-3xl flex-1 px-5 py-14 sm:px-8">
      <h1 className="font-s-heading text-3xl font-semibold tracking-tight">{words.title}</h1>
      {cart.state === "failed" ? (
        <>
          <p role="alert" className="mt-6">
            {words.loadFailed}
          </p>
          <p className="mt-4">
            <a href={cart.here} className={link}>
              {words.retry}
            </a>
          </p>
        </>
      ) : (
        <>
          {cart.problem && (
            <p role="alert" className="mt-6">
              {cart.problem}
            </p>
          )}
          {cart.state === "empty" ? (
            <div className="mt-8 space-y-4">
              <p>{words.empty}</p>
              <a href={cart.productsHref} className={link}>
                {words.emptyLink}
              </a>
            </div>
          ) : (
            <>
              <CartForms cart={cart}>
                <ul className="mt-8 divide-y divide-s-line border-y border-s-line">
                  {cart.lines.map((line) => (
                    <li key={line.id} className="flex flex-wrap gap-4 py-5">
                      <div className="size-20 shrink-0 overflow-hidden rounded-store bg-s-soft">
                        {line.picture && <img src={line.picture.src} srcSet={line.picture.srcSet} sizes="5rem" width={line.picture.width ?? undefined} height={line.picture.height ?? undefined} alt="" className="size-full object-cover" />}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <a href={line.href} className={`font-semibold ${line.gone ? "text-s-muted line-through" : ""}`}>
                          {line.title}
                        </a>
                        {line.details.map((detail) => (
                          <p key={detail} className="text-sm text-s-muted">
                            {detail}
                          </p>
                        ))}
                        {line.note && <p className="text-sm">{line.note}</p>}
                        <div className="flex flex-wrap items-end gap-3 pt-2">
                          <CartQuantityForm cart={cart} line={line} className="flex items-end gap-2" inputClassName="!my-0 !w-20" buttonClassName={quiet} />
                          <CartRemoveForm cart={cart} line={line} buttonClassName={quiet} />
                        </div>
                      </div>
                      <p className="font-semibold tabular-nums">{line.total}</p>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex items-baseline justify-between gap-4">
                  <span>{words.subtotal}</span>
                  <span className="text-lg font-semibold tabular-nums">{cart.subtotal}</span>
                </div>
                {cart.discount && (
                  <div className="mt-2 flex items-baseline justify-between gap-4">
                    <span>{cart.discount.label}</span>
                    <span className="font-semibold tabular-nums">{cart.discount.amount}</span>
                  </div>
                )}
                <div className="mt-6 border-t border-s-line pt-4">
                  <CartCodeForm cart={cart} className="flex flex-wrap items-end gap-2" labelClassName="w-full" noteClassName="text-sm" inputClassName="!my-0 !w-48" buttonClassName={quiet} />
                </div>
              </CartForms>
              {cart.blocked && <p className="mt-6">{cart.blocked}</p>}
              {cart.shippingNote && <p className="mt-2 text-sm text-s-muted">{cart.shippingNote}</p>}
              {cart.checkoutHref && (
                <p className="mt-6">
                  <a href={cart.checkoutHref} className="inline-flex min-h-12 items-center rounded-store bg-s-main px-7 font-semibold text-s-on-main">
                    {words.checkout}
                  </a>
                </p>
              )}
              <p className="mt-6">
                <a href={cart.productsHref} className={link}>
                  {words.continue}
                </a>
              </p>
            </>
          )}
        </>
      )}
    </main>
  );
}
