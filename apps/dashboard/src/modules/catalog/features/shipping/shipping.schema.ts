/**
 * The shipping page's forms: one way, and the number for orders through chat. They mirror the
 * API's bounds in `core/commerce/domain/checkout-rules.ts` (named beside each) and the phone rule
 * in `@orvistra/templates`; the API checks again. Pure.
 */
import { phoneOf } from "@orvistra/templates";
import { z } from "zod";
import { bothTexts, fromMinor, isWritten, toMinor } from "../../shared/catalog-rules";
import type { ShippingKind, ShippingWay, ShippingWayInput } from "../../shared/catalog.service";

/** MAX_SHIPPING_WAYS. */
export const MAX_SHIPPING_WAYS = 20;
/** The API's MONEY_MAX, in minor units. */
const MONEY_MAX = 1_000_000_000;

const text = (max: number) => z.string().trim().max(max, { error: "validation.tooLong" });
const texts = (max: number) => z.object({ en: text(max), ar: text(max) });

// ---- A way: WAY_NAME_MAX 60, DELIVERY_TIME_MAX 60, PICKUP_ADDRESS_MAX 300; zones are governorate keys ----

export const waySchema = (minorUnits: number) => {
  const amount = (required: boolean) =>
    z.string().refine((typed) => {
      const minor = toMinor(typed, minorUnits);
      // A price may be 0 (a free pick-up); "free over" is an amount above 0, or none.
      return minor !== undefined && (minor === null ? !required : minor <= MONEY_MAX && (required || minor > 0));
    }, { error: "catalog.variant.notAnAmount" });
  return z
    .object({
      id: z.string().optional(),
      kind: z.enum(["delivery", "pickup"] satisfies ShippingKind[]),
      name: texts(60).refine(isWritten, { path: ["root"], error: "validation.required" }),
      price: amount(true),
      freeOver: amount(false),
      /** Everywhere, or only `zones`. */
      everywhere: z.boolean(),
      zones: z.array(z.string()),
      deliveryTime: texts(60),
      pickupAddress: texts(300),
    })
    .refine((way) => way.kind !== "delivery" || way.everywhere || way.zones.length > 0, { path: ["zones"], error: "catalog.shipping.zones.none" })
    .refine((way) => way.kind !== "pickup" || isWritten(way.pickupAddress), { path: ["pickupAddress", "root"], error: "validation.required" });
};
export type WayValues = z.infer<ReturnType<typeof waySchema>>;

export const wayValues = (way: ShippingWay | undefined, minorUnits: number, kind: ShippingKind = "delivery"): WayValues =>
  way
    ? {
        id: way.id,
        kind: way.kind,
        name: bothTexts(way.name),
        price: fromMinor(way.price, minorUnits),
        freeOver: fromMinor(way.freeOver, minorUnits),
        everywhere: way.zones.length === 0,
        zones: [...way.zones],
        deliveryTime: bothTexts(way.deliveryTime),
        pickupAddress: bothTexts(way.pickupAddress),
      }
    : { kind, name: bothTexts(), price: "", freeOver: "", everywhere: true, zones: [], deliveryTime: bothTexts(), pickupAddress: bothTexts() };

/** A way as the API takes it: a pick-up reaches everyone and has an address; a delivery has places. */
export function toWayInput(values: WayValues, minorUnits: number): ShippingWayInput {
  const pickup = values.kind === "pickup";
  return {
    ...(values.id ? { id: values.id } : {}),
    kind: values.kind,
    name: values.name,
    price: toMinor(values.price, minorUnits) ?? 0,
    freeOver: toMinor(values.freeOver, minorUnits) ?? null,
    zones: pickup || values.everywhere ? [] : values.zones,
    deliveryTime: values.deliveryTime,
    ...(pickup ? { pickupAddress: values.pickupAddress } : {}),
  };
}

/** A way already saved, sent again as it is (the list is saved whole). */
export const asInput = (way: ShippingWay): ShippingWayInput => ({
  id: way.id,
  kind: way.kind,
  name: way.name,
  price: way.price,
  freeOver: way.freeOver,
  zones: way.zones,
  deliveryTime: way.deliveryTime,
  ...(way.pickupAddress ? { pickupAddress: way.pickupAddress } : {}),
});

// ---- The number for orders through chat: a phone the store's country takes ----

export const orderChatSchema = (country: string) =>
  z.object({ phone: z.string().refine((typed) => typed.trim() === "" || phoneOf(country, typed) !== null, { error: "catalog.shipping.chat.invalid" }) });
export type OrderChatValues = z.infer<ReturnType<typeof orderChatSchema>>;

/** Empty takes the number away. */
export const toOrderChatPhone = (values: OrderChatValues): string | null => (values.phone.trim() === "" ? null : values.phone.trim());
