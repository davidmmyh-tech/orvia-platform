import type { CartLineView, CartPageView } from "../../kit/cart.ts";
import { CartCodeForm, CartForms, CartQuantityForm, CartRemoveForm } from "../../kit/cart-parts.tsx";
import { Container, Glow, HorizonArc, HorizonButton, label, NightBand, NightPlaceholder, numbered, type Props, skyOf, Stars } from "./parts.tsx";

const pool = "bg-[radial-gradient(ellipse_at_50%_75%,color-mix(in_srgb,var(--s-link)_16%,transparent),transparent_70%)] bg-s-ink/[0.03]";
const field = "h-11 rounded-store bg-s-bg/60 px-3 text-s-ink ring-1 ring-s-ink/20 transition-shadow placeholder:text-s-ink/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-s-link disabled:opacity-60";
const quiet = `inline-flex min-h-11 items-center text-s-ink/60 underline-offset-8 transition-colors hover:text-s-ink hover:underline disabled:pointer-events-none ${label}`;

/**
 * Horizon's cart (docs/features/commerce/checkout.md, "The cart page"): the night band with the
 * page's title, then the lines as a numbered list, each its picture on a pool of light, and beside
 * them the summary kept in view: the subtotal, the discount, the code and the way to the
 * checkout, under a lit horizon line. Empty or unread, it is a quiet sky with one way on. Every
 * word and amount is the platform's; the forms are the kit's.
 */
export function CartView(props: Props & { cart: CartPageView }) {
  const { cart } = props;
  const { words } = cart;
  if (cart.state !== "filled")
    return (
      <main id="main" className="relative isolate flex flex-1 flex-col items-center justify-center overflow-hidden px-5 py-28 text-center sm:py-36">
        <Stars className="-z-10 [mask-image:linear-gradient(to_bottom,black_20%,transparent_85%)]" />
        <Glow className="-z-10" />
        {/* A moon low over the horizon: the cart waits. */}
        <span aria-hidden className="mb-10 block size-16 rounded-full bg-[radial-gradient(circle_at_35%_35%,color-mix(in_srgb,var(--s-ink)_95%,transparent),color-mix(in_srgb,var(--s-link)_80%,transparent))] shadow-[0_0_80px_color-mix(in_srgb,var(--s-link)_45%,transparent)]" />
        <h1 className="font-s-heading text-3xl uppercase tracking-[0.1em] rtl:tracking-normal sm:text-5xl">{words.title}</h1>
        {cart.problem && (
          <p role="alert" className="mt-6 max-w-md text-s-ink/80">
            {cart.problem}
          </p>
        )}
        <p role={cart.state === "failed" ? "alert" : undefined} className="mt-5 max-w-md text-s-ink/70">
          {cart.state === "failed" ? words.loadFailed : words.empty}
        </p>
        <div className="mt-10">{cart.state === "failed" ? <HorizonButton href={cart.here}>{words.retry}</HorizonButton> : <HorizonButton href={cart.productsHref}>{words.emptyLink}</HorizonButton>}</div>
        <HorizonArc />
      </main>
    );

  return (
    <main id="main" className="flex-1">
      <NightBand sky={skyOf(props)} title={words.title} />
      <Container className="pb-24 sm:pb-32">
        {cart.problem && (
          <p role="alert" className="mx-auto -mt-6 mb-10 max-w-2xl rounded-store px-5 py-4 text-center text-sm ring-1 ring-s-link/50">
            {cart.problem}
          </p>
        )}
        <CartForms cart={cart}>
          <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-20">
            <ol className="divide-y divide-s-line border-y border-s-line">
              {cart.lines.map((line, index) => (
                <Line key={line.id} cart={cart} line={line} index={index} />
              ))}
            </ol>
            <aside aria-label={words.subtotal} className="lg:sticky lg:top-28 lg:self-start">
              <div className="relative overflow-hidden rounded-store px-6 pt-8 pb-7 ring-1 ring-s-line">
                <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(to_right,transparent,var(--s-link),transparent)]" />
                <span aria-hidden className="absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,color-mix(in_srgb,var(--s-link)_14%,transparent),transparent)]" />
                <dl className="relative space-y-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className={`${label} text-s-ink/70`}>{words.subtotal}</dt>
                    <dd className="font-s-heading text-2xl tabular-nums text-s-link">{cart.subtotal}</dd>
                  </div>
                  {cart.discount && (
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                      <dt className="text-s-ink/70">{cart.discount.label}</dt>
                      <dd className="tabular-nums">{cart.discount.amount}</dd>
                    </div>
                  )}
                </dl>
                {cart.shippingNote && <p className="relative mt-3 text-xs text-s-ink/55">{cart.shippingNote}</p>}
                <div className="relative mt-6 border-t border-s-line pt-5">
                  <CartCodeForm cart={cart} className="flex flex-wrap items-center gap-x-3 gap-y-2" labelClassName={`w-full ${label} text-s-ink/60`} inputClassName={`${field} min-w-0 flex-1 uppercase tracking-[0.14em]`} buttonClassName={quiet} noteClassName="w-full text-sm text-s-ink/80" />
                </div>
                {cart.blocked && <p className="relative mt-6 text-sm text-s-ink/80">{cart.blocked}</p>}
                {cart.checkoutHref && (
                  <a href={cart.checkoutHref} className="relative mt-7 flex min-h-12 w-full items-center justify-center rounded-store bg-s-ink px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-s-bg transition-colors duration-200 hover:bg-s-link focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-s-link rtl:text-sm rtl:tracking-normal">
                    {words.checkout}
                  </a>
                )}
                <p className="relative mt-4 text-center">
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

/** One line: its number, its picture on a pool of light, its name and choices, its quantity and its total. */
function Line({ cart, line, index }: { cart: CartPageView; line: CartLineView; index: number }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-4 py-7 sm:grid-cols-[auto_6.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-x-7">
      <span aria-hidden className={`${label} hidden text-s-link sm:block`}>
        {numbered(index)}
      </span>
      <a href={line.href} tabIndex={-1} aria-hidden className={`block size-24 overflow-hidden rounded-store sm:size-[6.5rem] ${pool} ${line.gone ? "opacity-40 grayscale" : ""}`}>
        {line.picture ? <img src={line.picture.src} {...(line.picture.srcSet ? { srcSet: line.picture.srcSet, sizes: "7rem" } : {})} alt="" width={line.picture.width ?? undefined} height={line.picture.height ?? undefined} loading="lazy" decoding="async" className="size-full object-cover" /> : <NightPlaceholder name={line.title} small />}
      </a>
      <div className="min-w-0 space-y-1.5">
        <a href={line.href} className={`line-clamp-3 font-s-heading text-base uppercase tracking-[0.1em] underline-offset-8 hover:underline rtl:tracking-normal ${line.gone ? "text-s-ink/50 line-through" : ""}`}>
          {line.title}
        </a>
        {line.details.map((detail) => (
          <p key={detail} className="text-sm text-s-ink/60">
            {detail}
          </p>
        ))}
        {line.note && <p className="text-sm text-s-link">{line.note}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
          <CartQuantityForm cart={cart} line={line} className="flex items-center gap-2" inputClassName={`${field} w-16 text-center tabular-nums`} buttonClassName={quiet} />
          <CartRemoveForm cart={cart} line={line} buttonClassName={quiet} />
        </div>
      </div>
      <p className="col-start-2 font-s-heading text-lg tabular-nums text-s-link sm:col-start-auto sm:text-end">{line.total}</p>
    </li>
  );
}
