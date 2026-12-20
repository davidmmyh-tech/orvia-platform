/**
 * A discount's form. It mirrors the API's bounds in `core/commerce/domain/discount-rules.ts`
 * (DISCOUNT_BOUNDS, `isCode`); the API checks again. Pure.
 */
import { z } from "zod";
import { fromMinor, isWritten, toMinor } from "../../shared/catalog-rules";
import type { Discount, DiscountInput } from "../../shared/discounts.service";

/** DISCOUNT_BOUNDS. */
export const DISCOUNT_BOUNDS = { codeMax: 32, name: 60, percentMax: 100, amountMax: 100_000_000, usageLimitMax: 1_000_000, daysMax: 366, products: 100 } as const;
/** `isCode`, before it is made upper case. */
const CODE = /^[A-Za-z0-9_-]{3,32}$/;

const whole = (max: number) => (typed: string) => /^\d{1,9}$/.test(typed.trim()) && Number(typed) >= 1 && Number(typed) <= max;

export const discountSchema = (minorUnits: number) =>
  z
    .object({
      kind: z.enum(["code", "automatic"]),
      code: z.string(),
      name: z.object({ en: z.string().trim().max(DISCOUNT_BOUNDS.name, { error: "validation.tooLong" }), ar: z.string().trim().max(DISCOUNT_BOUNDS.name, { error: "validation.tooLong" }) }),
      valueKind: z.enum(["percent", "fixed"]),
      value: z.string(),
      target: z.enum(["order", "products"]),
      products: z.array(z.object({ id: z.string(), title: z.string() })).max(DISCOUNT_BOUNDS.products, { error: "discounts.form.products.tooMany" }),
      minimum: z.string().refine((typed) => {
        const minor = toMinor(typed, minorUnits);
        return minor === null || (minor !== undefined && minor > 0 && minor <= DISCOUNT_BOUNDS.amountMax);
      }, { error: "catalog.variant.notAnAmount" }),
      usageLimit: z.string().refine((typed) => typed.trim() === "" || whole(DISCOUNT_BOUNDS.usageLimitMax)(typed), { error: "discounts.form.wholeNumber" }),
      oncePerShopper: z.boolean(),
      /** "" starts it now; a day starts it at that day's start in the store's time. */
      startsOn: z.string(),
      /** "" runs it with no end. */
      days: z.string().refine((typed) => typed.trim() === "" || whole(DISCOUNT_BOUNDS.daysMax)(typed), { error: "discounts.form.days.invalid" }),
    })
    .superRefine((values, ctx) => {
      if (values.kind === "code" && !CODE.test(values.code.trim())) ctx.addIssue({ code: "custom", path: ["code"], message: values.code.trim() === "" ? "validation.required" : "discounts.form.code.invalid" });
      if (values.kind === "automatic" && !isWritten(values.name)) ctx.addIssue({ code: "custom", path: ["name"], message: "discounts.form.name.required" });
      if (values.valueKind === "percent" ? !whole(DISCOUNT_BOUNDS.percentMax)(values.value) : !validAmount(values.value, minorUnits))
        ctx.addIssue({ code: "custom", path: ["value"], message: values.valueKind === "percent" ? "discounts.form.percent.invalid" : "catalog.variant.notAnAmount" });
      if (values.target === "products" && values.products.length === 0) ctx.addIssue({ code: "custom", path: ["products"], message: "discounts.form.products.required" });
    });

const validAmount = (typed: string, minorUnits: number) => {
  const minor = toMinor(typed, minorUnits);
  return typeof minor === "number" && minor > 0 && minor <= DISCOUNT_BOUNDS.amountMax;
};

export type DiscountValues = z.infer<ReturnType<typeof discountSchema>>;

/** A new discount's form, or a saved one's. A start that has passed is not asked again. */
export function discountValues(discount: Discount | undefined, minorUnits: number, locale: "en" | "ar"): DiscountValues {
  if (!discount)
    return { kind: "code", code: "", name: { en: "", ar: "" }, valueKind: "percent", value: "", target: "order", products: [], minimum: "", usageLimit: "", oncePerShopper: false, startsOn: "", days: "" };
  return {
    kind: discount.kind,
    code: discount.code ?? "",
    name: discount.name,
    valueKind: discount.valueKind,
    value: discount.valueKind === "percent" ? String(discount.value) : fromMinor(discount.value, minorUnits),
    target: discount.target,
    products: discount.products.map((product) => ({ id: product.id, title: product.title[locale] || product.title[locale === "en" ? "ar" : "en"] })),
    minimum: fromMinor(discount.minimumSubtotal, minorUnits),
    usageLimit: discount.usageLimit === null ? "" : String(discount.usageLimit),
    oncePerShopper: discount.oncePerShopper,
    startsOn: discount.state === "scheduled" ? discount.startsOn : "",
    days: discount.days === null ? "" : String(discount.days),
  };
}

/** The API's body for the form's values. */
export function toDiscountInput(values: DiscountValues, minorUnits: number): DiscountInput {
  const code = values.kind === "code";
  return {
    kind: values.kind,
    ...(code ? { code: values.code.trim().toUpperCase() } : {}),
    name: { en: values.name.en.trim(), ar: values.name.ar.trim() },
    valueKind: values.valueKind,
    value: values.valueKind === "percent" ? Number(values.value) : (toMinor(values.value, minorUnits) as number),
    target: values.target,
    ...(values.target === "products" ? { productIds: values.products.map((product) => product.id) } : {}),
    ...(values.minimum.trim() ? { minimumSubtotal: toMinor(values.minimum, minorUnits) as number } : {}),
    ...(values.usageLimit.trim() ? { usageLimit: Number(values.usageLimit) } : {}),
    oncePerShopper: code && values.oncePerShopper,
    ...(values.startsOn ? { startsOn: values.startsOn } : {}),
    ...(values.days.trim() ? { days: Number(values.days) } : {}),
  };
}
