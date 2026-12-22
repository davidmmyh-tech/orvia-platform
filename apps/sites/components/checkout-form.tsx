"use client";

import { formatMoney, type Governorate, type Language, OTHER_AREA, readAddress, shopperSchema, textIn } from "@orvistra/templates";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { type CartData, type CartWayData, discountLine } from "@/lib/cart-rules";

/** The texts the form shows, in the page's language: the page reads the catalog and hands them over. */
export type CheckoutText = Record<
  | "contact"
  | "name"
  | "phone"
  | "phoneHint"
  | "email"
  | "emailHint"
  | "address"
  | "governorate"
  | "governorateChoose"
  | "area"
  | "areaChoose"
  | "areaOther"
  | "areaText"
  | "city"
  | "line"
  | "way"
  | "wayNone"
  | "pickupAt"
  | "note"
  | "summary"
  | "subtotal"
  | "discount"
  | "shipping"
  | "total"
  | "free"
  | "cash"
  | "pay"
  | "payCash"
  | "payOnline"
  | "payOnlineNote"
  | "payTest"
  | "payUnavailable"
  | "place"
  | "chat"
  | "required"
  | "phoneInvalid"
  | "emailInvalid"
  | "tooLong"
  | "unknown"
  | "wayRequired"
  | "totalChanged"
  | "wayGone"
  | "discountGone"
  | "discountUsed"
  | "failed"
  | "tooMany"
  | "saved"
  | "savedChoose"
  | "saveAddress"
  | "signIn",
  string
>;

/** The signed-in shopper, for the form: their email and saved addresses, each with its words in the page's language (shopper-accounts.md). */
export interface CheckoutAccount {
  email: string;
  addresses: Array<{ id: string; label: string; input: { governorate?: string; area?: string; areaText?: string; city?: string; line?: string } }>;
}

type Field = "name" | "phone" | "email" | "note" | "governorate" | "area" | "areaText" | "city" | "line" | "way";
type Notice = "totalChanged" | "wayGone" | "discountGone" | "discountUsed" | "failed" | "tooMany" | "payUnavailable" | null;

interface Props {
  /** The cart as the page read it, priced with no address yet. */
  start: CartData;
  country: string;
  language: Language;
  defaultLanguage: Language;
  /** The country's list of places, or null where a city is typed. */
  places: readonly Governorate[] | null;
  /** One placing: the same key answers the same order, however many times it is sent. */
  placingKey: string;
  /** The order page's address in this language, the reference and its secret added after. */
  orderPath: string;
  /** Where the shopper goes when the cart cannot be ordered any more. */
  cartPath: string;
  /** The signed-in shopper, or null for a guest. */
  account: CheckoutAccount | null;
  /** The account page in this language, where a guest signs in; null where there is none (the demo). */
  accountPath: string | null;
  text: CheckoutText;
  /** The sample store (docs/features/sites/demo.md): the form is there to look at; it prices nothing again and places nothing. */
  demo?: boolean;
}

/**
 * The checkout form (docs/features/commerce/checkout.md). It talks only to its own host
 * (`/api/cart`, `/api/orders`). Choosing a governorate or a way prices the cart again; every
 * total shown is the API's. What is wrong with a field is said under it; the rest above the
 * buttons, with what was typed kept.
 */
export function CheckoutForm({ start, country, language, defaultLanguage, places, placingKey, orderPath, cartPath, account, accountPath, text, demo = false }: Props) {
  const router = useRouter();
  const [cart, setCart] = useState(start);
  const [values, setValues] = useState<Record<Field, string>>({ name: "", phone: "", email: account?.email ?? "", note: "", governorate: "", area: "", areaText: "", city: "", line: "", way: start.way ?? "" });
  const [problems, setProblems] = useState<Partial<Record<Field, string>>>({});
  const [sending, setSending] = useState<"website" | "chat" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  // A saved address chosen, or the one typed to be saved after the order is placed.
  const [savedId, setSavedId] = useState("");
  const [saveIt, setSaveIt] = useState(false);
  // Cash unless the shopper picks paying online, which the cart offers only while the store's gateway works.
  const [payment, setPayment] = useState<"cash" | "online">("cash");
  const online = payment === "online" && cart.onlinePayment !== null;

  const say = (value: { en: string; ar: string }) => textIn(value, language, defaultLanguage);
  const money = (amount: number) => (cart.currency ? formatMoney(amount, cart.currency, cart.minorUnits, language, country) : "");
  const way = cart.ways.find((item) => item.id === cart.way) ?? null;
  // What the shopper chose shows at once; the totals follow when the API has priced it.
  const chosen = cart.ways.find((item) => item.id === values.way) ?? way;
  const delivery = chosen?.kind === "delivery";
  const governorate = places?.find((place) => place.key === values.governorate) ?? null;

  async function price(zone: string, wanted: string): Promise<CartData | null> {
    if (demo) return null;
    const search = new URLSearchParams({ ...(zone ? { zone } : {}), ...(wanted ? { way: wanted } : {}) });
    try {
      const res = await fetch(`/api/cart?${search.toString()}`);
      if (!res.ok) return null;
      const next = ((await res.json()) as { data: CartData }).data;
      setCart(next);
      setValues((now) => ({ ...now, way: next.way ?? "" }));
      return next;
    } catch {
      return null;
    }
  }

  const clear = (field: Field) => setProblems((now) => { if (!(field in now)) return now; const rest = { ...now }; delete rest[field]; return rest; });
  const set = (field: Field, value: string) => { setValues((now) => ({ ...now, [field]: value })); clear(field); };
  const choose = (field: "governorate" | "way", value: string) => {
    const next = { ...values, [field]: value, ...(field === "governorate" ? { area: "", areaText: "" } : {}) };
    setValues(next);
    clear(field);
    void price(next.governorate, next.way);
  };

  /** Fills the address with a saved one, and prices the cart for its governorate. */
  const fillSaved = (id: string) => {
    setSavedId(id);
    const saved = account?.addresses.find((item) => item.id === id);
    if (!saved) return;
    const next = { ...values, governorate: saved.input.governorate ?? "", area: saved.input.area ?? "", areaText: saved.input.areaText ?? "", city: saved.input.city ?? "", line: saved.input.line ?? "" };
    setValues(next);
    setProblems({});
    void price(next.governorate, next.way);
  };

  function check(): Partial<Record<Field, string>> {
    const found: Partial<Record<Field, string>> = {};
    const shopper = shopperSchema(country).safeParse({ name: values.name, phone: values.phone, email: values.email, note: values.note });
    if (!shopper.success)
      for (const issue of shopper.error.issues) {
        const field = issue.path[0] as Field;
        found[field] ??= issue.code === "too_big" ? text.tooLong : field === "phone" && values.phone.trim() ? text.phoneInvalid : field === "email" && values.email.trim() ? text.emailInvalid : text.required;
      }
    if (!way) found.way = text.wayRequired;
    if (delivery) {
      const read = readAddress(country, { governorate: values.governorate, area: values.area, areaText: values.areaText, city: values.city, line: values.line });
      if ("problems" in read) for (const problem of read.problems) found[problem.field as Field] ??= problem.problem === "too_long" ? text.tooLong : problem.problem === "unknown" ? text.unknown : text.required;
    }
    return found;
  }

  async function submit(channel: "website" | "chat", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (sending || demo) return;
    const found = check();
    setProblems(found);
    setNotice(null);
    if (Object.keys(found).length > 0 || !way) return;
    setSending(channel);
    const body = {
      key: placingKey,
      way: way.id,
      expectedTotal: cart.total,
      shopper: { name: values.name, phone: values.phone, email: values.email, note: values.note },
      ...(delivery ? { address: { governorate: values.governorate, area: values.area, areaText: values.areaText, city: values.city, line: values.line } } : {}),
      channel,
      language,
      payment: channel === "website" && online ? "online" : "cash",
    };
    try {
      const res = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const answer = (await res.json().catch(() => null)) as { data?: { reference: string; token: string; payUrl: string | null }; errorCode?: string; details?: Array<{ field: string; rule: string }> } | null;
      if (res.ok && answer?.data) {
        // The order is placed whatever happens to this: an address not saved is only typed again next time.
        if (account && saveIt && delivery && body.address) await fetch("/api/account", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: body.address }) }).catch(() => null);
        // Paying online: on to the gateway's own page, which sends the shopper back to the order's.
        if (answer.data.payUrl) {
          window.location.assign(answer.data.payUrl);
          return;
        }
        router.push(`${orderPath}?${new URLSearchParams({ ref: answer.data.reference, token: answer.data.token }).toString()}`);
        return;
      }
      setSending(null);
      const code = answer?.errorCode;
      if (code === "checkout_blocked" || code === "store_not_open") return router.push(cartPath);
      // Paying online stopped working: the cart is kept, and the form offers cash.
      if (code === "store_payment_unavailable" || (code === "validation_failed" && answer?.details?.some((detail) => detail.field === "payment"))) {
        setPayment("cash");
        await price(values.governorate, values.way);
        setNotice("payUnavailable");
        return;
      }
      if (code === "validation_failed") {
        const named: Partial<Record<Field, string>> = {};
        for (const detail of answer?.details ?? []) {
          // `channel` refused (no number for chat) is said where the shopper chooses how the order goes.
          const last = detail.field.split(".").at(-1) ?? "";
          const field = (last === "channel" ? "way" : last) as Field;
          named[field] ??= detail.rule === "invalid" ? (field === "email" ? text.emailInvalid : text.phoneInvalid) : detail.rule === "too_long" ? text.tooLong : detail.rule === "unknown" ? text.unknown : text.required;
        }
        setProblems(named);
        return;
      }
      if (code === "order_total_changed" || code === "shipping_way_unavailable" || code === "discount_used_up") {
        await price(values.governorate, values.way);
        setNotice(code === "order_total_changed" ? "totalChanged" : code === "discount_used_up" ? "discountGone" : "wayGone");
        return;
      }
      if (code === "discount_already_used") {
        setNotice("discountUsed");
        return;
      }
      setNotice(res.status === 429 ? "tooMany" : "failed");
    } catch {
      setSending(null);
      setNotice("failed");
    }
  }

  const hint = (field: Field, own?: string) => {
    const problem = problems[field];
    // The error takes the hint's place, so nothing below moves.
    return problem ? (
      <small id={`checkout-${field}-hint`} role="alert">
        {problem}
      </small>
    ) : own ? (
      <small id={`checkout-${field}-hint`}>{own}</small>
    ) : null;
  };
  const input = (field: Field, label: string, more: { type?: string; autoComplete?: string; dir?: "ltr"; maxLength?: number; own?: string } = {}) => (
    <p>
      <label htmlFor={`checkout-${field}`}>{label}</label>
      <br />
      <input
        id={`checkout-${field}`}
        name={field}
        type={more.type ?? "text"}
        dir={more.dir}
        autoComplete={more.autoComplete}
        maxLength={more.maxLength}
        value={values[field]}
        onChange={(event) => set(field, event.target.value)}
        aria-invalid={problems[field] ? true : undefined}
        aria-describedby={problems[field] || more.own ? `checkout-${field}-hint` : undefined}
      />
      <br />
      {hint(field, more.own)}
    </p>
  );
  const wayLine = (item: CartWayData) => {
    const detail = item.kind === "pickup" && item.pickupAddress ? text.pickupAt.replace("{address}", say(item.pickupAddress)) : say(item.deliveryTime);
    return `${say(item.name)} · ${item.cost === 0 ? text.free : money(item.cost)}${detail ? ` · ${detail}` : ""}`;
  };

  return (
    <form onSubmit={(event) => void submit("website", event)} noValidate className="mt-8">
      <fieldset>
        <legend>{text.contact}</legend>
        {input("name", text.name, { autoComplete: "name", maxLength: 80 })}
        {input("phone", text.phone, { type: "tel", autoComplete: "tel", dir: "ltr", maxLength: 24, own: text.phoneHint })}
        {input("email", text.email, { type: "email", autoComplete: "email", dir: "ltr", maxLength: 254, own: text.emailHint })}
      </fieldset>

      <fieldset>
        <legend>{text.address}</legend>
        {account && account.addresses.length > 0 && (
          <p>
            <label htmlFor="checkout-saved">{text.saved}</label>
            <br />
            <select id="checkout-saved" value={savedId} onChange={(event) => fillSaved(event.target.value)}>
              <option value="">{text.savedChoose}</option>
              {account.addresses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </p>
        )}
        {!account && accountPath && (
          <p>
            <a href={accountPath} className="underline underline-offset-4">
              {text.signIn}
            </a>
          </p>
        )}
        {places ? (
          <p>
            <label htmlFor="checkout-governorate">{text.governorate}</label>
            <br />
            <select id="checkout-governorate" value={values.governorate} onChange={(event) => choose("governorate", event.target.value)} aria-invalid={problems.governorate ? true : undefined} aria-describedby={problems.governorate ? "checkout-governorate-hint" : undefined}>
              <option value="">{text.governorateChoose}</option>
              {places.map((place) => (
                <option key={place.key} value={place.key}>
                  {place.name[language]}
                </option>
              ))}
            </select>
            <br />
            {hint("governorate")}
          </p>
        ) : null}
        {delivery && (
          <>
            {places ? (
              <p>
                <label htmlFor="checkout-area">{text.area}</label>
                <br />
                <select id="checkout-area" value={values.area} disabled={!governorate} onChange={(event) => set("area", event.target.value)} aria-invalid={problems.area ? true : undefined} aria-describedby={problems.area ? "checkout-area-hint" : undefined}>
                  <option value="">{text.areaChoose}</option>
                  {(governorate?.areas ?? []).map((area) => (
                    <option key={area.key} value={area.key}>
                      {area.name[language]}
                    </option>
                  ))}
                  <option value={OTHER_AREA}>{text.areaOther}</option>
                </select>
                <br />
                {hint("area")}
              </p>
            ) : (
              input("city", text.city, { autoComplete: "address-level2", maxLength: 80 })
            )}
            {values.area === OTHER_AREA && input("areaText", text.areaText, { maxLength: 80 })}
            {input("line", text.line, { autoComplete: "street-address", maxLength: 200 })}
            {account && savedId === "" && (
              <p>
                <label>
                  <input type="checkbox" checked={saveIt} onChange={(event) => setSaveIt(event.target.checked)} /> {text.saveAddress}
                </label>
              </p>
            )}
          </>
        )}
      </fieldset>

      <fieldset aria-describedby={problems.way ? "checkout-way-hint" : undefined}>
        <legend>{text.way}</legend>
        {cart.ways.length === 0 ? (
          <p>{text.wayNone}</p>
        ) : (
          cart.ways.map((item) => (
            <p key={item.id}>
              <label>
                <input type="radio" name="way" value={item.id} checked={values.way === item.id} onChange={() => choose("way", item.id)} /> {wayLine(item)}
              </label>
            </p>
          ))
        )}
        {hint("way")}
      </fieldset>

      {cart.onlinePayment && (
        <fieldset>
          <legend>{text.pay}</legend>
          <p>
            <label>
              <input type="radio" name="payment" value="cash" checked={payment === "cash"} onChange={() => setPayment("cash")} /> {text.payCash}
            </label>
          </p>
          <p>
            <label>
              <input type="radio" name="payment" value="online" checked={payment === "online"} onChange={() => setPayment("online")} /> {text.payOnline}
            </label>
          </p>
          {cart.onlinePayment.simulated && <p className="text-sm text-s-muted">{text.payTest}</p>}
        </fieldset>
      )}

      <p>
        <label htmlFor="checkout-note">{text.note}</label>
        <br />
        <textarea id="checkout-note" name="note" rows={3} maxLength={500} value={values.note} onChange={(event) => set("note", event.target.value)} />
      </p>

      <section aria-labelledby="checkout-summary" className="mt-8 border-t border-s-line pt-6">
        <h2 id="checkout-summary" className="text-lg font-semibold">
          {text.summary}
        </h2>
        <dl className="mt-3 space-y-2 tabular-nums">
          <div className="flex justify-between gap-4">
            <dt>{text.subtotal}</dt>
            <dd>{money(cart.subtotal)}</dd>
          </div>
          {cart.discount && (
            <div className="flex justify-between gap-4">
              <dt>{discountLine(text.discount, cart.discount, say)}</dt>
              <dd>{money(-cart.discount.amount)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt>{text.shipping}</dt>
            <dd>{way ? (cart.shipping === 0 ? text.free : money(cart.shipping)) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-4 text-lg font-semibold">
            <dt>{text.total}</dt>
            <dd>{money(cart.total)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-s-muted">{online ? text.payOnlineNote : text.cash}</p>
      </section>

      {/* What went wrong with the whole order, in a place kept above the buttons. */}
      <p role={notice ? "alert" : undefined} className="min-h-6">
        {notice ? text[notice] : ""}
      </p>
      <p className="flex flex-wrap gap-3">
        <button type="submit" disabled={demo || sending !== null} aria-busy={sending === "website"}>
          {text.place}
        </button>
        {/* An order sent on WhatsApp is paid in cash: kept in its place while paying online is chosen. */}
        {cart.chatOffered && (
          <button type="button" disabled={demo || sending !== null} aria-busy={sending === "chat"} onClick={() => void submit("chat")} className={`!border !border-s-line !bg-transparent !text-s-ink${online ? " invisible" : ""}`}>
            {text.chat}
          </button>
        )}
      </p>
    </form>
  );
}
