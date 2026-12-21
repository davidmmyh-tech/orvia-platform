/**
 * The forms of a store's orders: an address, and an order typed in. Their rules are the API's own,
 * from `@orvistra/templates` (`readAddress`, `phoneOf`, `CHECKOUT_BOUNDS`); the bounds of an order
 * mirror `ORDER_BOUNDS` in `core/commerce/domain/orders.dto.ts`. The API checks again. Pure.
 */
import { type AddressInput, CHECKOUT_BOUNDS, OTHER_AREA, phoneOf, type PlacedAddress, readAddress } from "@orvistra/templates";
import { z } from "zod";
import type { PostChannel, TypeBody } from "./orders.service";

/** ORDER_BOUNDS.quantity and ORDER_BOUNDS.lines. */
export const ORDER_QUANTITY_MAX = 999;
export const ORDER_LINES_MAX = 50;
/** The channels an order can be said to have come from (LINK_CHANNELS). */
export const POST_CHANNELS = ["facebook", "instagram", "tiktok", "linkedin"] as const satisfies readonly PostChannel[];

export const addressSchema = z.object({ governorate: z.string(), area: z.string(), areaText: z.string(), city: z.string(), line: z.string() });
export type AddressValues = z.infer<typeof addressSchema>;
export const EMPTY_ADDRESS: AddressValues = { governorate: "", area: "", areaText: "", city: "", line: "" };

/** An address as the form holds it, from one an order kept. */
export function addressValues(address: PlacedAddress | null): AddressValues {
  if (!address) return EMPTY_ADDRESS;
  const typed = address.area?.key === OTHER_AREA;
  return { governorate: address.governorate?.key ?? "", area: address.area?.key ?? "", areaText: typed ? (address.area?.name.en ?? "") : "", city: address.city ?? "", line: address.line };
}

/** What the API takes: only the fields typed. */
export const toAddressInput = (values: AddressValues): AddressInput => Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== "")) as AddressInput;

const PROBLEM_KEYS: Record<string, string> = { required: "validation.required", too_long: "validation.tooLong" };

/** The address read the way the API reads it, each problem under its field. */
export function checkAddress(country: string, values: AddressValues, context: z.RefinementCtx, path: string[]): void {
  const read = readAddress(country, toAddressInput(values));
  if ("problems" in read) for (const problem of read.problems) context.addIssue({ code: "custom", path: [...path, problem.field], message: PROBLEM_KEYS[problem.problem] ?? "validation.pickOne" });
}

export const typeOrderSchema = (country: string) =>
  z
    .object({
      name: z.string().trim().min(1, { error: "validation.required" }).max(CHECKOUT_BOUNDS.name, { error: "validation.tooLong" }),
      phone: z.string().refine((typed) => phoneOf(country, typed) !== null, { error: "orders.type.phone.invalid" }),
      email: z.string().trim().max(CHECKOUT_BOUNDS.email, { error: "validation.tooLong" }).refine((typed) => typed === "" || z.email().safeParse(typed).success, { error: "validation.email" }),
      language: z.enum(["en", "ar"]),
      way: z.string().min(1, { error: "validation.pickOne" }),
      delivery: z.boolean(),
      address: addressSchema,
      /** Where it came from, by the merchant's word; "" is not said. */
      cameFrom: z.union([z.literal(""), z.enum(POST_CHANNELS)]),
      campaignId: z.string(),
      lines: z
        .array(z.object({ variantId: z.string(), label: z.string(), quantity: z.number().int().min(1).max(ORDER_QUANTITY_MAX) }))
        .min(1, { error: "orders.type.noItems" })
        .max(ORDER_LINES_MAX),
    })
    .superRefine((values, context) => {
      if (values.delivery) checkAddress(country, values.address, context, ["address"]);
    });
export type TypeOrderValues = z.infer<ReturnType<typeof typeOrderSchema>>;

export const typeOrderDefaults = (language: "en" | "ar"): TypeOrderValues => ({ name: "", phone: "", email: "", language, way: "", delivery: false, address: EMPTY_ADDRESS, cameFrom: "", campaignId: "", lines: [] });

export const toTypeBody = (values: TypeOrderValues): TypeBody => ({
  shopper: { name: values.name.trim(), phone: values.phone, ...(values.email.trim() ? { email: values.email.trim() } : {}) } as TypeBody["shopper"],
  way: values.way,
  language: values.language,
  lines: values.lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
  ...(values.cameFrom ? { cameFrom: values.cameFrom } : {}),
  ...(values.campaignId ? { campaignId: values.campaignId } : {}),
  ...(values.delivery ? { address: toAddressInput(values.address) } : {}),
});

/** A line added again adds to its quantity, up to the most. */
export function addLine(lines: TypeOrderValues["lines"], line: TypeOrderValues["lines"][number]): TypeOrderValues["lines"] {
  const at = lines.findIndex((each) => each.variantId === line.variantId);
  if (at < 0) return [...lines, line];
  return lines.map((each, index) => (index === at ? { ...each, quantity: Math.min(ORDER_QUANTITY_MAX, each.quantity + line.quantity) } : each));
}
