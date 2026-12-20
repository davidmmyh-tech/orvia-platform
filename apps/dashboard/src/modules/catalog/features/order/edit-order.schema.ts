/**
 * Editing an order: its quantities (0 takes a line away, one stays) and a delivery's address. The
 * bounds mirror ORDER_BOUNDS in `core/commerce/domain/orders.dto.ts`; the address is read the API's
 * way. The API checks again. Pure.
 */
import { z } from "zod";
import { addressSchema, addressValues, checkAddress, ORDER_QUANTITY_MAX, toAddressInput } from "../../shared/order-form.schema";
import type { EditBody, MerchantOrder } from "../../shared/orders.service";

export const editOrderSchema = (country: string, delivery: boolean) =>
  z
    .object({
      lines: z.array(z.object({ id: z.string(), label: z.string(), quantity: z.number().int().min(0).max(ORDER_QUANTITY_MAX) })),
      address: addressSchema,
    })
    .superRefine((values, context) => {
      if (!values.lines.some((line) => line.quantity > 0)) context.addIssue({ code: "custom", path: ["lines"], message: "orders.edit.keepOne" });
      if (delivery) checkAddress(country, values.address, context, ["address"]);
    });
export type EditOrderValues = z.infer<ReturnType<typeof editOrderSchema>>;

export const editOrderValues = (order: MerchantOrder, label: (line: MerchantOrder["lines"][number]) => string): EditOrderValues => ({
  lines: order.lines.map((line) => ({ id: line.id, label: label(line), quantity: line.quantity })),
  address: addressValues(order.address),
});

/** Only what changed is sent: the address only on a delivery. */
export const toEditBody = (values: EditOrderValues, order: MerchantOrder): EditBody => ({
  lines: values.lines.filter((line) => line.quantity !== order.lines.find((each) => each.id === line.id)?.quantity).map(({ id, quantity }) => ({ id, quantity })),
  ...(order.way.kind === "delivery" ? { address: toAddressInput(values.address) } : {}),
});
